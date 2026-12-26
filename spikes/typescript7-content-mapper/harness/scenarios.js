// The scenarios for the assumptions 1 to 3 of the migration plan. They are independent of the driver,
// so the same ones run against `tsc --lsp` and against VS Code.
//
// Kinds of checks:
// - "claim": passes if the behavior that the plan relies on (or predicts) is observed.
// - "control": proves that the scenario can detect a failure at all.
// - "info": only records what happens.
"use strict";

const path = require("path");

/** Deliberate type error in every file. If it is reported, the file has really been type checked. */
const canary = `/** @type {number} */ const canary = "canary";`;
const canaryMessage = "Type 'string' is not assignable to type 'number'.";

// Parts of the hover texts that only appear, if the types of the packages are used.
const chaiType = "Chai.";
const mochaType = "Mocha.";

const collectionMarker = `{ "version": "1", "name": "spike", "type": "collection" }\n`;

/** A `.bru` file with a single `tests` block with the given lines of code. */
function bru(...lines) {
    return [
        "meta {",
        "  name: spike",
        "  type: http",
        "}",
        "",
        "tests {",
        ...[canary, ...lines].map((line) => `  ${line}`),
        "}",
        "",
    ].join("\n");
}

/** A Javascript file, e.g. a shared script. */
function js(...lines) {
    return ["// @ts-check", canary, ...lines, ""].join("\n");
}

const testUsingAllGlobals = [
    `test("status", () => {`,
    `  expect(res.getStatus()).to.equal(200);`,
    `  bru.setVar("url", req.getUrl());`,
    `});`,
];

/** Returns the position of the character at `offset` within the first occurrence of `needle`. */
function positionOf(content, needle, offset = 0) {
    const index = content.indexOf(needle);

    if (index < 0) {
        throw new Error(`"${needle}" not found`);
    }

    const linesUpToPosition = content.slice(0, index + offset).split("\n");

    return {
        line: linesUpToPosition.length - 1,
        character: linesUpToPosition.at(-1).length,
    };
}

// ---------------------------------------------------------------------------------------------------------------------
// Assumption 1: `bruno-runtime.d.ts` outside of the workspace can be referenced by its absolute path.

const usingRuntimeObjects = bru(
    `const value = bru.getEnvVar("a");`,
    `req.getUrl();`,
    `/** @type {boolean} */ const wrongType = bru.getEnvVar("a");`,
);

function runtimeDefinitionsScenario({ id, title, mapPath, expectLoaded }) {
    return {
        id,
        assumption: 1,
        title,
        files: {
            "bruno.json": collectionMarker,
            "main.bru": usingRuntimeObjects,
        },
        deps: { ".": "current" },
        mapperOptions: (workspace) => ({
            runtimeDefinitionsPath: mapPath(workspace.runtimeDefinitionsPath),
        }),
        async run(t) {
            const file = await t.open("main.bru");
            const errors = await t.errorsOf(file);
            const hover = await t.hover(file, usingRuntimeObjects, "getEnvVar");
            const definitions = await t.definitions(
                file,
                usingRuntimeObjects,
                "getEnvVar",
            );
            const onlyExpectedError =
                errors.length === 1 && errors[0].code === 2322;

            if (expectLoaded) {
                t.check(
                    "claim",
                    "only the deliberate wrong type is reported, so `bru` / `req` are known and typed",
                    onlyExpectedError,
                    errors,
                );
                t.check(
                    "claim",
                    "hover shows the type from `bruno-runtime.d.ts`",
                    hover.includes("getEnvVar(key: string): string"),
                    hover,
                );
                t.check(
                    "claim",
                    "definition leads to `bruno-runtime.d.ts`",
                    definitions.some(
                        (d) => path.basename(d) === "bruno-runtime.d.ts",
                    ),
                    definitions,
                );
            } else {
                t.check(
                    "control",
                    "with a wrong path, the runtime objects are unknown",
                    !hover.includes("getEnvVar(key: string): string"),
                    { hover, errors },
                );
                t.check(
                    "info",
                    "what the user would see for a wrong path",
                    null,
                    errors,
                );
            }
        },
    };
}

const runtimeDefinitionsScenarios = [
    runtimeDefinitionsScenario({
        id: "a1-native-path",
        title: "Native absolute path (with space, apostrophe, parentheses, `&` and `ü`)",
        mapPath: (p) => p,
        expectLoaded: true,
    }),
    runtimeDefinitionsScenario({
        id: "a1-forward-slashes",
        title: "Absolute path with forward slashes (differs from the native form on Windows only)",
        mapPath: (p) => p.replaceAll("\\", "/"),
        expectLoaded: true,
    }),
    runtimeDefinitionsScenario({
        id: "a1-backslashes",
        title: "Absolute path with backslashes (the native form on Windows)",
        mapPath: (p) => p.replaceAll("/", "\\"),
        expectLoaded: true,
    }),
    runtimeDefinitionsScenario({
        id: "a1-wrong-path",
        title: "Control: path of a file that does not exist",
        mapPath: (p) => `${p}.missing.d.ts`,
        expectLoaded: false,
    }),
];

// ---------------------------------------------------------------------------------------------------------------------
// Assumption 2: the supplemental script makes `expect` / `test` visible to other files,
// and identical declarations from many Bruno files cause no errors.

const sharedScript = js(
    `expect(1).to.equal(1);`,
    `test("shared", () => {});`,
    `bru.setVar("a", "b");`,
);

async function checkGlobalsInScript(t, file, kind, description, visible) {
    const errors = await t.errorsOf(file);
    const expectHover = await t.hover(file, sharedScript, "expect(1)");
    const testHover = await t.hover(file, sharedScript, `test("shared"`);
    const typed =
        errors.length === 0 &&
        expectHover.includes(chaiType) &&
        testHover.includes(mochaType);

    t.check(kind, description, typed === visible, {
        errors,
        expectHover,
        testHover,
    });
}

const globalsInOtherFiles = {
    id: "a2-other-files",
    assumption: 2,
    title: "`expect` / `test` in a `.js` file, while a Bruno file is open and after closing it",
    files: {
        "bruno.json": collectionMarker,
        "main.bru": bru(...testUsingAllGlobals),
        "shared.js": sharedScript,
    },
    deps: { ".": "current" },
    async run(t) {
        const main = await t.open("main.bru");
        const script = await t.open("shared.js");

        t.check(
            "claim",
            "no error in the Bruno file",
            (await t.errorsOf(main)).length === 0,
            await t.errorsOf(main),
        );
        await checkGlobalsInScript(
            t,
            script,
            "claim",
            "`expect`, `test` and `bru` are typed in the `.js` file while the Bruno file is open",
            true,
        );

        await t.close(main);

        await checkGlobalsInScript(
            t,
            script,
            "claim",
            'they are gone after closing the Bruno file (the plan predicts "only while a Bruno file is open")',
            false,
        );
    },
};

/**
 * Opens several Bruno files (each with its own supplemental script) and checks all of them.
 * With `expectClean: false`, at least one error is expected (and recorded).
 */
function manyFilesScenario({
    id,
    title,
    collections,
    deps,
    declarations,
    typesFolder,
    kind = "claim",
    expectClean = true,
    expectedType = chaiType,
    typeAcquisition = false,
    lines = [],
    ...rest
}) {
    const files = {};
    const bruFiles = [];

    for (const [folder, count] of Object.entries(collections)) {
        files[`${folder}/bruno.json`] = collectionMarker;

        for (let i = 0; i < count; i++) {
            const file = `${folder}/request${i}.bru`;
            files[file] = bru(...testUsingAllGlobals, ...lines);
            bruFiles.push(file);
        }
    }

    return {
        ...rest,
        id,
        assumption: 2,
        title,
        files,
        deps,
        typeAcquisition,
        mapperOptions: (workspace) => ({
            ...(declarations && { declarations }),
            ...(typesFolder && { typesFolder: workspace.path(typesFolder) }),
        }),
        async run(t) {
            const opened = [];

            for (const file of bruFiles) {
                opened.push(await t.open(file));
            }

            const results = [];

            const expectHoverOf = (file) =>
                t.hover(file, files[t.relative(file)], "expect(res");

            // The types are downloaded in the background, after the files have been opened.
            const deadline = Date.now() + 60_000;
            while (
                typeAcquisition &&
                Date.now() < deadline &&
                ((await t.errorsOf(opened[0])).length > 0 ||
                    !(await expectHoverOf(opened[0])).includes(expectedType))
            ) {
                await new Promise((resolve) => setTimeout(resolve, 1_000));
            }

            for (const file of t.sample(opened)) {
                results.push({
                    file: t.relative(file),
                    errors: await t.errorsOf(file),
                    expectHover: await expectHoverOf(file),
                });
            }

            const withErrors = results.filter((r) => r.errors.length > 0);
            const untyped = results.filter(
                (r) => !r.expectHover.includes(expectedType),
            );
            const summary = {
                openedFiles: opened.length,
                checkedFiles: results.length,
                filesWithErrors: withErrors.length,
                filesWithUntypedExpect: untyped.length,
                examples: [...new Set([...withErrors, ...untyped])]
                    .filter(
                        (r, i, all) =>
                            all.findIndex(
                                (other) =>
                                    path.dirname(other.file) ===
                                    path.dirname(r.file),
                            ) === i,
                    )
                    .slice(0, 3),
            };

            t.check(
                kind,
                expectClean
                    ? `no error in any file and the hover of \`expect\` contains \`${expectedType}\``
                    : "the duplicate declarations are reported",
                kind === "info"
                    ? null
                    : expectClean
                      ? withErrors.length === 0 && untyped.length === 0
                      : withErrors.length > 0,
                summary,
            );
        },
    };
}

const globalsScenarios = [
    globalsInOtherFiles,
    {
        ...globalsInOtherFiles,
        id: "a2-alt-shared-other-files",
        title: "Alternative 2: `expect` / `test` in a `.js` file",
        mapperOptions: (workspace) => ({
            declarations: "shared",
            typesFolder: workspace.root,
        }),
    },
    manyFilesScenario({
        id: "a2-many-files",
        title: "100 Bruno files with identical declarations in one collection",
        collections: { a: 100 },
        deps: { a: "current" },
    }),
    manyFilesScenario({
        id: "a2-control-const",
        title: "Control: `declare const` instead of `declare var` (a real duplicate)",
        collections: { a: 3 },
        deps: { a: "current" },
        declarations: "const",
        kind: "control",
        expectClean: false,
    }),
    manyFilesScenario({
        id: "a2-two-collections",
        title: "Two collections with the same type versions in separate `node_modules`",
        collections: { a: 2, b: 2 },
        deps: { a: "current", b: "current" },
    }),
    manyFilesScenario({
        id: "a2-two-versions",
        title: "Two collections with different versions of `@types/chai` / `@types/mocha`",
        collections: { a: 2, b: 2 },
        deps: { a: "current", b: "older" },
    }),
    manyFilesScenario({
        id: "a2-no-types",
        title: "Collection without `@types/chai` / `@types/mocha`",
        collections: { a: 2 },
        deps: {},
    }),
    manyFilesScenario({
        id: "a2-mixed",
        title: "One collection with the type packages, one without",
        collections: { a: 2, b: 2 },
        deps: { a: "current" },
    }),
    manyFilesScenario({
        id: "a2-mixed-untyped-first",
        title: "One collection without the type packages (opened first), one with them",
        collections: { a: 2, b: 2 },
        deps: { b: "current" },
    }),
    manyFilesScenario({
        id: "a2-ata-no-types",
        title: "Collection without the type packages, with automatic type acquisition",
        collections: { a: 2 },
        deps: {},
        typeAcquisition: true,
    }),
    manyFilesScenario({
        id: "a2-ata-mixed-untyped-first",
        title: "Collection without the type packages (opened first), one with them, with automatic type acquisition",
        collections: { a: 2, b: 2 },
        deps: { b: "current" },
        typeAcquisition: true,
    }),
    // Alternatives for the failures above.
    manyFilesScenario({
        id: "a2-alt-nocheck-untyped-first",
        title: "Alternative 1: `// @ts-nocheck` in the supplemental script, collection without types first",
        collections: { a: 2, b: 2 },
        deps: { b: "current" },
        declarations: "nocheck",
        kind: "info",
    }),
    manyFilesScenario({
        id: "a2-alt-shared-no-types",
        title: "Alternative 2 (same declarations in all files): no type packages, so `any`",
        collections: { a: 2 },
        deps: {},
        declarations: "shared",
        // The hover of a call of a value with the type `any`.
        expectedType: "() => any",
    }),
    manyFilesScenario({
        id: "a2-ata-alt-shared-no-types",
        title: "Alternative 2 without type packages, with automatic type acquisition",
        collections: { a: 2 },
        deps: {},
        declarations: "shared",
        typeAcquisition: true,
    }),
    manyFilesScenario({
        id: "a2-alt-shared-mixed",
        title: "Alternative 2: collection without types (opened first), all use the types of the other one",
        collections: { a: 2, b: 2 },
        deps: { b: "current" },
        declarations: "shared",
        typesFolder: "b",
    }),
    manyFilesScenario({
        id: "a2-alt-shared-two-versions",
        title: "Alternative 2: different versions, all use the types of the first collection",
        collections: { a: 2, b: 2 },
        deps: { a: "current", b: "older" },
        declarations: "shared",
        typesFolder: "a",
    }),
    ...shippedTypesScenarios(),
];

/**
 * Alternative 3: the mapper package contains the types. The setups in which alternative 2 differs are also run with
 * that one (`-vs-shared`).
 */
function shippedTypesScenarios() {
    const setup = (name, title, options) => ({
        ...options,
        id: `a2-shipped-${name}`,
        title: `Alternative 3 (types shipped with the mapper): ${title}`,
        declarations: "shipped",
    });
    const withShared = (scenario) => ({
        ...scenario,
        id: `${scenario.id}-vs-shared`,
        title: scenario.title.replace(
            /^.*?:/,
            "Alternative 2, for comparison:",
        ),
        declarations: "shared",
        typesFolder: "a",
        kind: "info",
    });

    const onlyChai = setup("only-chai", "only `@types/chai` is installed", {
        collections: { a: 2 },
        deps: { a: "current" },
        omittedDeps: ["@types/mocha"],
    });
    const ownChai = setup(
        "own-chai",
        "scripts also `require` the `chai` of their collection, in different versions",
        {
            collections: { a: 2, b: 2 },
            deps: { a: "current", b: "older" },
            lines: [`require("chai").expect(1).to.equal(1);`],
        },
    );

    return [
        ...[
            setup("many-files", "100 Bruno files", {
                collections: { a: 100 },
                deps: {},
            }),
            setup("no-types", "collection without type packages", {
                collections: { a: 2 },
                deps: {},
            }),
            setup(
                "mixed-untyped-first",
                "collection without types (opened first), one with them",
                { collections: { a: 2, b: 2 }, deps: { b: "current" } },
            ),
            setup("two-versions", "two collections with different versions", {
                collections: { a: 2, b: 2 },
                deps: { a: "current", b: "older" },
            }),
            onlyChai,
            withShared(onlyChai),
            ownChai,
            withShared(ownChai),
        ].map(manyFilesScenario),
        {
            ...globalsInOtherFiles,
            id: "a2-shipped-other-files",
            title: "Alternative 3: `expect` / `test` in a `.js` file, without type packages",
            deps: {},
            mapperOptions: () => ({ declarations: "shipped" }),
        },
        shippedVersionScenario({
            id: "a2-shipped-version-root",
            title: "Alternative 3: other versions of the types are installed in the root of the workspace / project",
            folder: ".",
            expectShipped: false,
        }),
        shippedVersionScenario({
            id: "a2-shipped-version-subfolder",
            title: "Alternative 3: other versions of the types are installed in a collection in a subfolder",
            folder: "collection",
            expectShipped: true,
        }),
    ];
}

/** Which types are used, if the user has installed other versions than the ones that are shipped. */
function shippedVersionScenario({ id, title, folder, expectShipped }) {
    const content = bru(...testUsingAllGlobals);
    const file = path.posix.join(folder, "main.bru");

    return {
        id,
        assumption: 2,
        title,
        files: {
            [path.posix.join(folder, "bruno.json")]: collectionMarker,
            [file]: content,
        },
        deps: { [folder]: "older" },
        mapperOptions: () => ({ declarations: "shipped" }),
        async run(t) {
            const opened = await t.open(file);
            const errors = await t.errorsOf(opened);
            const definitions = (
                await t.definitions(opened, content, "equal(200)")
            ).map(t.relative);

            t.check("claim", "no errors", errors.length === 0, errors);
            t.check(
                "claim",
                `\`expect\` has the types ${expectShipped ? "that are shipped with the mapper" : "that the user has installed"}`,
                definitions.length > 0 &&
                    definitions.every(
                        (d) => d.startsWith("..") === expectShipped,
                    ),
                definitions,
            );
        },
    };
}

// ---------------------------------------------------------------------------------------------------------------------
// Assumption 3: `require` in virtual `.js` files is resolved in the inferred project.

/**
 * Every line assigns a value of a required module to a variable with a wrong type.
 * So an error for the line proves that the module was resolved and typed (an unresolved module has the type `any`).
 */
const requireCases = [
    ["relative path without extension", "./lib/helper", "answer"],
    ["relative path with extension", "./lib/helper.js", "answer"],
    ["directory with `index.js`", "./lib/folder", "answer"],
    ["ES module syntax", "./lib/esm", "answer"],
    ["JSON file", "./lib/data.json", "answer"],
    ["folder outside of the collection", "../shared/util", "answer"],
    ["package with types in `node_modules`", "typed-package", "answer"],
    ["package that only has `@types`", "chai", "expect"],
    ["package without any types", "untyped-package", "answer"],
];

function requireBru(folderDescription) {
    return bru(
        ...requireCases.map(
            ([, specifier, property], i) =>
                `/** @type {boolean} */ const v${i} = require("${specifier}").${property};`,
        ),
        `const { answer } = require("./lib/helper");`,
        `test("${folderDescription}", () => {`,
        `  const inCallback = require("./lib/helper");`,
        `  inCallback.greet(123);`,
        `});`,
    );
}

const requireFiles = {
    "collection/bruno.json": collectionMarker,
    "collection/main.bru": requireBru("root"),
    "collection/sub/nested/nested.bru": requireBru("nested"),
    "collection/lib/helper.js": [
        "module.exports = {",
        "    answer: 42,",
        "    /** @param {string} name */",
        "    greet: (name) => name,",
        "};",
        "",
    ].join("\n"),
    "collection/lib/folder/index.js": "module.exports = { answer: 42 };\n",
    "collection/lib/esm.js": "export const answer = 42;\n",
    "collection/lib/data.json": `{ "answer": 42 }\n`,
    "shared/util.js": "module.exports = { answer: 42 };\n",
    // Placed in the workspace root, so that they don't collide with the `node_modules` of `collection-deps`.
    "node_modules/typed-package/package.json": `{ "name": "typed-package", "version": "1.0.0", "main": "index.js" }\n`,
    "node_modules/typed-package/index.js": "exports.answer = 42;\n",
    "node_modules/typed-package/index.d.ts":
        "export declare const answer: number;\n",
    "node_modules/untyped-package/package.json": `{ "name": "untyped-package", "version": "1.0.0", "main": "index.js" }\n`,
    "node_modules/untyped-package/index.js": "exports.answer = 42;\n",
};

function requireScenario({ id, title, mapperOptions, kind, rewritten }) {
    return {
        id,
        assumption: 3,
        title,
        files: requireFiles,
        deps: { collection: "current" },
        mapperOptions: () => mapperOptions,
        async run(t) {
            for (const relativePath of [
                "collection/main.bru",
                "collection/sub/nested/nested.bru",
            ]) {
                const file = await t.open(relativePath);
                const content = requireFiles[relativePath];
                const errors = await t.errorsOf(file);
                const lines = content.split("\n");
                const errorsForLine = (needle) =>
                    errors.filter((e) => lines[e.line]?.includes(needle));
                const fileName = path.basename(relativePath);
                // Without rewriting, relative paths only work by chance in the collection root.
                const relativeShouldWork = rewritten || fileName === "main.bru";

                if (kind === "control") {
                    if (fileName === "nested.bru") {
                        t.check(
                            "control",
                            `${fileName}: without rewriting, a path relative to the collection root does not resolve`,
                            errorsForLine(`v0 =`).some((e) => e.code === 2307),
                            errors,
                        );
                    }
                    continue;
                }

                for (const [
                    i,
                    [description, specifier],
                ] of requireCases.entries()) {
                    const resolved = errorsForLine(`v${i} =`).length > 0;
                    const isUntyped = specifier === "untyped-package";

                    t.check(
                        isUntyped ? "info" : "claim",
                        `${fileName}: ${description} (\`${specifier}\`) is resolved and typed`,
                        isUntyped ? null : resolved === relativeShouldWork,
                        resolved
                            ? errorsForLine(`v${i} =`)[0].message
                            : "not typed (no error)",
                    );
                }

                t.check(
                    "claim",
                    `${fileName}: \`require\` within a callback is typed`,
                    errorsForLine("greet(123)").length > 0,
                    errorsForLine("greet(123)"),
                );
                t.check(
                    "claim",
                    `${fileName}: no further errors`,
                    // 2322 / 2345: the deliberate type errors, 7016: the untyped package (the project is `strict`).
                    errors.every((e) => [2322, 2345, 7016].includes(e.code)),
                    errors.filter((e) => ![2322, 2345, 7016].includes(e.code)),
                );

                const hover = await t.hover(file, content, "greet(123)");
                t.check(
                    "claim",
                    `${fileName}: hover shows the signature from the required file`,
                    hover.includes("greet: (name: string) => string"),
                    hover,
                );

                const definitions = await t.definitions(
                    file,
                    content,
                    "greet(123)",
                );
                t.check(
                    "claim",
                    `${fileName}: definition leads into the required file`,
                    definitions.some((d) => d.endsWith("helper.js")),
                    definitions.map(t.relative),
                );

                // The rewritten string is mapped as an "atom", the rest of the line must stay usable.
                const pathDefinitions = await t.definitions(
                    file,
                    content,
                    `./lib/helper");`,
                    3,
                );
                t.check(
                    "claim",
                    `${fileName}: definition on the path string leads to the required file`,
                    pathDefinitions.some((d) => d.endsWith("helper.js")),
                    pathDefinitions.map(t.relative),
                );
            }

            t.check(
                "info",
                "compiler options of the inferred project",
                null,
                t.getCompilerOptions(),
            );
        },
    };
}

const requireScenarios = [
    requireScenario({
        id: "a3-require",
        title: "`require` with paths rewritten to be relative to the Bruno file",
        mapperOptions: {},
        kind: "claim",
        rewritten: true,
    }),
    requireScenario({
        id: "a3-control-no-rewrite",
        title: "Control: paths not rewritten",
        mapperOptions: { rewriteRequire: false },
        kind: "control",
        rewritten: false,
    }),
];

const otherModulePaths = bru(
    `/** @type {import("./lib/helper")} */ let fromJsDoc;`,
    `const fromDynamicImport = await import("./lib/helper");`,
    "const fromTemplateLiteral = require(`./lib/helper`);",
);

/** At runtime and with the plugin, all of these are relative to the collection root. The plan only mentions `require`. */
const otherModulePathsScenario = {
    id: "a3-other-module-paths",
    assumption: 3,
    title: "Paths relative to the collection root that are not `require` calls with a string literal",
    files: {
        "bruno.json": collectionMarker,
        "lib/helper.js": "module.exports = { answer: 42 };\n",
        "sub/nested.bru": otherModulePaths,
    },
    deps: { ".": "current" },
    async run(t) {
        const errors = await t.errorsOf(await t.open("sub/nested.bru"));

        t.check(
            "info",
            'errors of a nested file, if only `require("...")` is rewritten',
            null,
            errors,
        );
    },
};

// ---------------------------------------------------------------------------------------------------------------------
// Assumption 4: "ignore" directives without an original position hide errors in synthesized code.

/** Also contains an error in the first character of the block, i.e. directly behind synthesized code. */
const userErrors = [
    "meta {",
    "  name: spike",
    "}",
    "",
    "tests {firstCharacter;",
    `  ${canary}`,
    `  test("status", () => {`,
    `    inCallback;`,
    `  });`,
    "}",
    "",
].join("\n");

/** Returns the errors that are not caused by the code of `userErrors`, and the ones of it that are missing. */
function splitUserErrors(errors) {
    const expected = ["firstCharacter", "inCallback"];
    const isExpected = (error, name) =>
        error.message.includes(`Cannot find name '${name}'`);

    return {
        others: errors.filter(
            (e) => !expected.some((name) => isExpected(e, name)),
        ),
        missing: expected.filter(
            (name) => !errors.some((e) => isExpected(e, name)),
        ),
    };
}

function synthesizedErrorsScenario({ id, title, ignoreSynthesized }) {
    return {
        id,
        assumption: 4,
        title,
        files: { "bruno.json": collectionMarker, "main.bru": userErrors },
        deps: { ".": "current" },
        mapperOptions: () => ({
            synthesizedErrors: true,
            ...(ignoreSynthesized && { ignoreSynthesized }),
        }),
        async run(t) {
            const errors = await t.errorsOf(await t.open("main.bru"));
            const { others, missing } = splitUserErrors(errors);

            if (ignoreSynthesized) {
                t.check(
                    "claim",
                    "no error for the synthesized code",
                    others.length === 0,
                    others,
                );
            } else {
                t.check(
                    "control",
                    "without directives, the errors in the synthesized code are reported",
                    others.length > 0,
                    others,
                );
            }

            t.check(
                "claim",
                "the errors of the user code are reported, also in the first character behind synthesized code",
                missing.length === 0,
                errors,
            );
        },
    };
}

/** Mistakes of users that the parser might only notice behind the end of the code block. */
const unbalancedCode = {
    "missing-brace": "if (true) {",
    "missing-parenthesis": `test("a", () => {}`,
    "extra-brace": "}",
    "unterminated-template": "const a = `abc",
    "unterminated-comment": "/* abc",
    "missing-operand": "const a = 1 +",
    "unfinished-member": "bru.",
};

function syntaxErrorsScenario({ id, title, ignoreSynthesized }) {
    const files = { "bruno.json": collectionMarker };

    for (const [name, code] of Object.entries(unbalancedCode)) {
        files[`${name}.bru`] = bru(code);
    }

    return {
        id,
        assumption: 4,
        title,
        files,
        deps: { ".": "current" },
        mapperOptions: () => ({
            ...(ignoreSynthesized && { ignoreSynthesized }),
        }),
        async run(t) {
            for (const name of Object.keys(unbalancedCode)) {
                const file = await t.open(`${name}.bru`);
                const errors = await t.errorsOf(file);
                // Only one file at a time, so that one broken file cannot affect the others.
                await t.close(file, { waitForRelease: false });

                t.check(
                    ignoreSynthesized ? "claim" : "info",
                    `${name} (\`${unbalancedCode[name].replaceAll("`", "'")}\`): an error is reported`,
                    ignoreSynthesized ? errors.length > 0 : null,
                    errors.map(({ line, code, message }) => ({
                        line,
                        code,
                        message,
                    })),
                );
            }
        },
    };
}

/** Whether directives are also an option for the failures of assumption 2. */
const ignoredSupplementalScenario = {
    ...manyFilesScenario({
        id: "a4-supplemental-untyped-first",
        title: "Directive for the supplemental script, one collection without the type packages (opened first)",
        collections: { a: 2, b: 2 },
        deps: { b: "current" },
        kind: "info",
    }),
    assumption: 4,
    mapperOptions: () => ({ ignoreSynthesized: [-1, -1] }),
};

const synthesizedCodeScenarios = [
    synthesizedErrorsScenario({
        id: "a4-control-no-directives",
        title: "Control: errors in synthesized code without directives",
    }),
    synthesizedErrorsScenario({
        id: "a4-ignore-no-original",
        title: "Directives with an invalid original range (`-1, -1`)",
        ignoreSynthesized: [-1, -1],
    }),
    synthesizedErrorsScenario({
        id: "a4-ignore-empty-original",
        title: "Directives with an empty original range at the start of the file (`0, 0`)",
        ignoreSynthesized: [0, 0],
    }),
    syntaxErrorsScenario({
        id: "a4-syntax-errors-without-directives",
        title: "Syntax errors of users without directives",
    }),
    syntaxErrorsScenario({
        id: "a4-syntax-errors-with-directives",
        title: "Syntax errors of users with directives",
        ignoreSynthesized: [-1, -1],
    }),
    ignoredSupplementalScenario,
];

module.exports = {
    scenarios: [
        ...runtimeDefinitionsScenarios,
        ...globalsScenarios,
        ...requireScenarios,
        otherModulePathsScenario,
        ...synthesizedCodeScenarios,
    ],
    positionOf,
    canary,
    canaryMessage,
    bru,
    js,
    testUsingAllGlobals,
    collectionMarker,
};
