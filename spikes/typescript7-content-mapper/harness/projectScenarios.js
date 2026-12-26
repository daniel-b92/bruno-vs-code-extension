// The scenarios for the assumptions 7 to 9 of the migration plan. Like the ones in `scenarios.js`, they run against
// `tsc --lsp` and against VS Code. The ones with a `tsc` property additionally run with `tsc -p`.
"use strict";

const fs = require("fs");
const path = require("path");
const { canary, canaryMessage, collectionMarker, js } = require("./scenarios");

const mapperPackage = "@spike/bruno-content-mapper";

/** A `.bru` file with the given blocks. */
function bruFile(...blocks) {
    return ["meta {", "  name: spike", "}", "", ...blocks.flat()].join("\n");
}

function block(name, ...lines) {
    return [`${name} {`, ...lines.map((line) => `  ${line}`), "}", ""];
}

/** A file of a Yaml collection with a single script with the given lines of code. */
function ymlFile(...lines) {
    return [
        "info:",
        "  name: spike",
        "runtime:",
        "  scripts:",
        "    - type: tests",
        "      code: |-",
        ...lines.map((line) => `        ${line}`),
        "",
    ].join("\n");
}

// ---------------------------------------------------------------------------------------------------------------------
// Assumption 7: quick fixes that insert several lines work within a single verbatim span.

const implementTitle = "Implement interface";
const implementAllTitle = "Implement all unimplemented interfaces";
const typedef = (name) =>
    `/** @typedef {{ a: string, b(x: number): void }} ${name} */`;
const emptyClass = (name, type) => [
    `/** @implements {${type}} */`,
    `class ${name} {`,
    "}",
];
const typesWithDependency = [
    "export interface Other { x: number }",
    "export interface I { b(o: Other): Other }",
    "",
].join("\n");

/** The line ranges of the content of all blocks, for checking where edits are applied. */
function blockLineRanges(content) {
    const lines = content.split(/\r?\n/);
    const ranges = [];

    lines.forEach((line, index) => {
        if (/^(script:|tests)\S* \{$/.test(line)) {
            ranges.push({
                first: index,
                last: lines.indexOf("}", index) - 1,
            });
        }
    });

    return ranges;
}

/**
 * Errors that the same quick fix also causes in a plain `.js` file (see `a7-plain-js`): TS adds type annotations,
 * and a property without initializer.
 */
const isAlsoCausedInPlainJs = ({ code }) => code === 8010 || code === 2564;

/** Opens the file, returns the quick fixes with the given title and applies the first one. */
async function applyQuickFix(t, driver, file, title) {
    const errorsBefore = await t.errorsOf(file);
    const actions = (await driver.codeActions(file)).filter((a) =>
        a.title.startsWith(title),
    );
    const edits = actions[0]?.edits[file] ?? [];
    const content = edits.length
        ? await driver.applyEdits(file, edits)
        : undefined;
    const errorsAfter = content ? await t.errorsOf(file) : [];

    return { errorsBefore, errorsAfter, actions, edits, content };
}

function implementInterfaceScenario({
    id,
    title,
    fileName = "main.bru",
    content,
    extensions,
    files = {},
    extraChecks = () => {},
}) {
    return {
        id,
        assumption: 7,
        title,
        extensions,
        files: {
            "bruno.json": collectionMarker,
            [fileName]: content,
            ...files,
        },
        deps: { ".": "current" },
        async run(t, driver) {
            const file = await t.open(fileName);
            const result = await applyQuickFix(t, driver, file, implementTitle);
            const { edits, errorsBefore, errorsAfter } = result;

            t.check(
                "control",
                "the class does not implement the interface before the fix",
                errorsBefore.some((e) => e.code === 2420),
                errorsBefore,
            );
            t.check(
                "claim",
                `"${implementTitle}" is offered and inserts several lines`,
                edits
                    .map((e) => e.newText)
                    .join("")
                    .split("\n").length > 2,
                { actions: result.actions.map((a) => a.title), edits },
            );
            t.check(
                "claim",
                "after applying it, the class implements the interface",
                result.content !== undefined &&
                    !errorsAfter.some((e) => e.code === 2420),
                errorsAfter,
            );
            t.check(
                "claim",
                "the only errors afterwards are the ones that the same fix also causes in a plain `.js` file",
                errorsAfter.every(isAlsoCausedInPlainJs),
                errorsAfter,
            );
            t.check("info", "the content after applying the fix", null, {
                lines: result.content?.split("\n"),
            });
            extraChecks(t, result);
        },
    };
}

/** Assumption of the plan: "Edits outside of verbatim spans are dropped by TS". */
function checkNoImportInBlocks(t, { content, edits, actions }) {
    t.check(
        "claim",
        "no `import` statement ends up within a block (the plan expects edits outside of verbatim spans to be dropped)",
        !/^\s*import /m.test(content ?? ""),
        {
            actions: actions.map((a) => a.title),
            edits,
            lines: content?.split("\n"),
        },
    );
}

const singleBlock = bruFile(
    block("tests", canary, typedef("I"), ...emptyClass("B", "I")),
);

const quickFixScenarios = [
    implementInterfaceScenario({
        id: "a7-single-block",
        title: "Members of an interface within a block",
        content: singleBlock,
        extraChecks(t, { edits, content }) {
            const [range] = blockLineRanges(singleBlock);
            t.check(
                "claim",
                "all edits are within the block",
                edits.length > 0 &&
                    edits.every(
                        ({ range: { start, end } }) =>
                            start.line >= range.first && end.line <= range.last,
                    ),
                { edits, range },
            );
            t.check(
                "claim",
                "the inserted members are indented deeper than the class",
                /\n {2}class B \{\n {6}a: string;\n {6}b\(x: number\) \{\n/.test(
                    content ?? "",
                ),
                content?.split("\n"),
            );
        },
    }),
    implementInterfaceScenario({
        id: "a7-split-spans",
        title: "Class around a relative `require`, i.e. the block consists of several spans",
        content: bruFile(
            block(
                "tests",
                canary,
                typedef("I"),
                "/** @implements {I} */",
                "class B {",
                "  c() {",
                `    return require("./lib/helper");`,
                "  }",
                "}",
            ),
        ),
        files: { "lib/helper.js": "module.exports = 1;\n" },
    }),
    implementInterfaceScenario({
        id: "a7-crlf",
        title: "A file with CRLF line breaks",
        content: singleBlock.replaceAll("\n", "\r\n"),
        extraChecks(t, { edits, content }) {
            t.check("info", "line breaks of the edits and the result", null, {
                editsWithCrlf: edits.filter((e) => e.newText.includes("\r\n"))
                    .length,
                editsWithLfOnly: edits.filter((e) =>
                    /(?<!\r)\n/.test(e.newText),
                ).length,
                resultHasLfOnly: /(?<!\r)\n/.test(content ?? ""),
            });
        },
    }),
    implementInterfaceScenario({
        id: "a7-yaml",
        title: "A script in a file of a Yaml collection",
        fileName: "main.yml",
        extensions: [".yml"],
        files: { "opencollection.yml": "opencollection: 1.0.0\n" },
        content: ymlFile(
            "// @ts-check",
            canary,
            typedef("I"),
            ...emptyClass("B", "I"),
        ),
        extraChecks(t, { content }) {
            const scriptLines = (content ?? "")
                .split("code: |-\n")[1]
                ?.split("\n")
                .filter((line) => line.trim() !== "");
            t.check(
                "claim",
                "all lines of the script are still indented like the Yaml block, so the Yaml stays intact",
                scriptLines?.every((line) => line.startsWith(" ".repeat(8))) ??
                    false,
                scriptLines,
            );
        },
    }),
    {
        id: "a7-two-blocks",
        assumption: 7,
        title: '"Implement all unimplemented interfaces" with classes in two blocks',
        files: {
            "bruno.json": collectionMarker,
            "main.bru": bruFile(
                block(
                    "script:pre-request",
                    typedef("I"),
                    ...emptyClass("B", "I"),
                ),
                block("tests", canary, typedef("J"), ...emptyClass("C", "J")),
            ),
        },
        deps: { ".": "current" },
        async run(t, driver) {
            const file = await t.open("main.bru");
            const { errorsAfter, edits, content } = await applyQuickFix(
                t,
                driver,
                file,
                implementAllTitle,
            );
            t.check(
                "claim",
                "the fix changes both blocks and both classes implement their interface afterwards",
                edits.length === 4 && !errorsAfter.some((e) => e.code === 2420),
                { edits, errorsAfter, lines: content?.split("\n") },
            );
        },
    },
    implementInterfaceScenario({
        id: "a7-needs-import",
        title: "The fix also needs an import, the class is in the second block",
        content: bruFile(
            block("script:pre-request", "const unused = 1;"),
            block(
                "tests",
                canary,
                `/** @typedef {import("./types").I} I */`,
                ...emptyClass("B", "I"),
            ),
        ),
        files: { "types.d.ts": typesWithDependency },
        extraChecks: checkNoImportInBlocks,
    }),
    {
        id: "a7-missing-import",
        assumption: 7,
        title: "Quick fix for a missing import",
        files: {
            "bruno.json": collectionMarker,
            "main.bru": bruFile(block("tests", canary, "helper();")),
            "lib/helper.js": "export function helper() {}\n",
        },
        deps: { ".": "current" },
        async run(t, driver) {
            // Only known to the auto-import of TS, if it is part of the project.
            await t.open("lib/helper.js");
            const file = await t.open("main.bru");
            const result = await applyQuickFix(t, driver, file, "Add import");
            checkNoImportInBlocks(t, result);
            t.check(
                "info",
                "errors after applying it",
                null,
                result.errorsAfter,
            );
        },
    },
    {
        id: "a7-fix-all",
        assumption: 7,
        title: "`source.fixAll` (often run on save) with a missing import",
        files: {
            "bruno.json": collectionMarker,
            "main.bru": bruFile(block("tests", canary, "helper();")),
            "lib/helper.js": "export function helper() {}\n",
        },
        deps: { ".": "current" },
        async run(t, driver) {
            await t.open("lib/helper.js");
            const file = await t.open("main.bru");
            await t.errorsOf(file);
            const actions = await driver.sourceActions(file, "source.fixAll");
            const edits = actions.flatMap((a) => a.edits[file] ?? []);
            const content = edits.length
                ? await driver.applyEdits(file, edits)
                : undefined;
            checkNoImportInBlocks(t, { actions, edits, content });
        },
    },
    {
        id: "a7-plain-js",
        assumption: 7,
        title: "Control: the same fix in a plain `.js` file",
        files: {
            "bruno.json": collectionMarker,
            "main.js": js(typedef("I"), ...emptyClass("B", "I")),
        },
        async run(t, driver) {
            const file = await t.open("main.js");
            const { errorsAfter, content } = await applyQuickFix(
                t,
                driver,
                file,
                implementTitle,
            );
            t.check("info", "what TS does without a content mapper", null, {
                errorsAfter,
                lines: content?.split("\n"),
            });
        },
    },
];

quickFixScenarios.push({
    id: "a7-plain-js-crlf",
    assumption: 7,
    title: "Control: line breaks of the same fix in a plain `.js` file with CRLF",
    files: {
        "bruno.json": collectionMarker,
        "main.js": js(typedef("I"), ...emptyClass("B", "I")).replaceAll(
            "\n",
            "\r\n",
        ),
    },
    async run(t, driver) {
        const file = await t.open("main.js");
        const { edits, content } = await applyQuickFix(
            t,
            driver,
            file,
            implementTitle,
        );
        t.check("info", "line breaks of the edits and the result", null, {
            editsWithLfOnly: edits.filter((e) => /(?<!\r)\n/.test(e.newText))
                .length,
            resultHasLfOnly: /(?<!\r)\n/.test(content ?? ""),
        });
    },
});

// ---------------------------------------------------------------------------------------------------------------------
// Assumption 8: Bruno files are type checked in a project with a `tsconfig.json` that doesn't set `allowJs`.

/** The options of the config that the extension creates (`suggestCreatingTsConfigsForCollections`). */
const generatedCompilerOptions = {
    module: "commonjs",
    target: "es2025",
    lib: ["ES2025"],
    noEmit: true,
    allowJs: true,
};

function tsconfig({
    compilerOptions = {},
    optedIn = true,
    mapperOptions,
    include,
    ...rest
} = {}) {
    return JSON.stringify(
        {
            compilerOptions,
            ...(optedIn && {
                contentMappers: [
                    {
                        package: mapperPackage,
                        extensions: [".bru"],
                        options: mapperOptions,
                    },
                ],
            }),
            exclude: ["node_modules"],
            include,
            ...rest,
        },
        null,
        4,
    );
}

/** Only reported with the default options of TS 7 (`strict`), the configs of the scenarios set `strict: false`. */
const strictProbe = "function probe(parameter) {}";
const isStrictError = ({ code }) => code === 7006;

const bruForProjects = bruFile(
    block(
        "tests",
        canary,
        strictProbe,
        `bru.getEnvVar("a");`,
        `expect(1).to.equal(1);`,
    ),
);

const globalsUsage = [
    `bru.setVar("a", req.getUrl() + res.getStatus());`,
    `expect(1).to.equal(1);`,
    `test("shared", () => {});`,
];
const scriptUsingGlobals = js(...globalsUsage);

const isUnknownName = ({ code }) =>
    [2304, 2552, 2580, 2582, 2593].includes(code);

async function getProject(t, driver, file) {
    if (!driver.projectOf) {
        return "(not available in VS Code)";
    }

    const config = await driver.projectOf(file);

    return config ? t.relative(config) : "(inferred)";
}

const isNotChecked = ({ code }) => code === "NOT_CHECKED";

/**
 * @param {object} scenario
 * @param {object} scenario.config the options of `tsconfig`
 * @param {boolean} [scenario.expectConfigOptions] whether the options of the config are expected to apply
 */
function allowJsScenario({
    id,
    title,
    configName = "tsconfig.json",
    config,
    expectConfigOptions = true,
}) {
    const { compilerOptions, ...rest } = config;

    return {
        id,
        assumption: 8,
        title,
        installMapper: true,
        files: {
            "bruno.json": collectionMarker,
            "main.bru": bruForProjects,
            "script.js": scriptUsingGlobals,
            [configName]: tsconfig({
                ...rest,
                compilerOptions: {
                    ...generatedCompilerOptions,
                    allowJs: undefined,
                    strict: false,
                    ...compilerOptions,
                },
            }),
        },
        deps: { ".": "current" },
        async run(t, driver) {
            const bru = await t.open("main.bru");
            const errors = await t.errorsOf(bru);
            const bruProject = await getProject(t, driver, bru);
            const script = await t.open("script.js");
            const scriptErrors = await t.errorsOf(script);

            t.check(
                "claim",
                "the Bruno file is type checked",
                !errors.some(isNotChecked),
                errors,
            );
            t.check(
                "claim",
                expectConfigOptions
                    ? "the options of the config apply to it (no error for `strict`)"
                    : "it is checked with the default options, as the plan expects (error for `strict`)",
                errors.some(isStrictError) !== expectConfigOptions,
                { project: bruProject, errors },
            );
            t.check(
                "claim",
                "the runtime objects are known in the Bruno file",
                !errors.some(isUnknownName),
                errors,
            );
            t.check("info", "projects, and errors in `script.js`", null, {
                bruProject,
                scriptProject: await getProject(t, driver, script),
                runtimeObjectsInScript: !scriptErrors.some(isUnknownName),
                scriptErrors,
            });
        },
        tsc: [
            {
                project: configName,
                check({ files, errors }) {
                    // Without the mapper in the config, `tsc` doesn't know `.bru` files.
                    const optedIn = config.optedIn !== false;
                    const bruErrors = errors.filter((e) =>
                        e.startsWith("main.bru"),
                    );

                    return [
                        ...(optedIn ? [true] : []).map(() => ({
                            kind: "claim",
                            description:
                                "`tsc -p` type checks the Bruno file (canary)",
                            passed: bruErrors.some((e) =>
                                e.includes(canaryMessage),
                            ),
                            observed: { files, errors },
                        })),
                        {
                            kind: "info",
                            description:
                                "files of the program and errors of `tsc -p`",
                            passed: null,
                            observed: { files, errors },
                        },
                    ];
                },
            },
        ],
    };
}

const allowJsScenarios = [
    allowJsScenario({
        id: "a8-allow-js",
        title: "Control: `allowJs: true`",
        config: {
            compilerOptions: { allowJs: true },
            include: ["**/*"],
        },
    }),
    allowJsScenario({
        id: "a8-unset",
        title: "`allowJs` is not set",
        config: { include: ["**/*"] },
    }),
    allowJsScenario({
        id: "a8-false",
        title: "`allowJs: false`",
        config: { compilerOptions: { allowJs: false }, include: ["**/*"] },
    }),
    allowJsScenario({
        id: "a8-no-include",
        title: "`allowJs` is not set, no `include`",
        config: {},
    }),
    allowJsScenario({
        id: "a8-files",
        title: "`allowJs` is not set, the Bruno file is listed in `files`",
        config: { files: ["main.bru"] },
    }),
    allowJsScenario({
        id: "a8-check-js",
        title: "`checkJs: true`, `allowJs` is not set",
        config: { compilerOptions: { checkJs: true }, include: ["**/*"] },
    }),
    allowJsScenario({
        id: "a8-jsconfig",
        title: "`jsconfig.json` without `allowJs`",
        configName: "jsconfig.json",
        config: { include: ["**/*"] },
    }),
    allowJsScenario({
        id: "a8-not-opted-in",
        title: "Config without `contentMappers`, `allowJs` is not set",
        config: { optedIn: false, include: ["**/*"] },
        expectConfigOptions: false,
    }),
    allowJsScenario({
        id: "a8-not-opted-in-allow-js",
        title: "Config without `contentMappers`, `allowJs: true`",
        config: {
            optedIn: false,
            compilerOptions: { allowJs: true },
            include: ["**/*"],
        },
        expectConfigOptions: false,
    }),
];

allowJsScenarios.push({
    id: "a8-without-ts-check",
    assumption: 8,
    title: "Control: virtual code without `// @ts-check`, `allowJs` is not set",
    installMapper: true,
    files: {
        "bruno.json": collectionMarker,
        "main.bru": bruForProjects,
        "tsconfig.json": tsconfig({
            mapperOptions: { omitTsCheck: true },
            compilerOptions: {
                ...generatedCompilerOptions,
                allowJs: undefined,
            },
            include: ["**/*"],
        }),
    },
    deps: { ".": "current" },
    async run(t, driver) {
        const bru = await t.open("main.bru");
        const errors = await t.errorsOf(bru);
        t.check(
            "control",
            "without `// @ts-check`, the Bruno file is not type checked",
            errors.some(isNotChecked),
            errors,
        );
    },
});

// ---------------------------------------------------------------------------------------------------------------------
// Assumption 9: `bru`, `req` and `res` are available in `.js` files of an `additionalContextRoots` folder that has its
// own `tsconfig.json`.

const sharedScriptPath = "shared/script.js";
const bruPath = "collection/main.bru";

/** The configs that `suggestCreatingTsConfigsForCollections` creates, plus the opt-in for the collection. */
const collectionConfig = tsconfig({
    compilerOptions: generatedCompilerOptions,
    include: ["**/*", "../shared"],
});
const contextRootConfig = (options = {}) =>
    tsconfig({
        optedIn: false,
        ...options,
        compilerOptions: {
            ...generatedCompilerOptions,
            ...options.compilerOptions,
        },
    });

/**
 * @param {object} scenario
 * @param {("script" | "bru")[]} [scenario.order] the order in which the two files are opened
 * @param {"claim" | "info"} [scenario.kind]
 */
function contextRootScenario({
    id,
    title,
    collection,
    contextRoot,
    order = ["script", "bru"],
    kind = "claim",
    withoutBru = false,
    tsc = false,
    scriptPath = sharedScriptPath,
    deps = { ".": "current" },
}) {
    return {
        id,
        assumption: 9,
        title,
        installMapper: true,
        files: {
            "collection/bruno.json": collectionMarker,
            [bruPath]: bruFile(block("tests", canary)),
            [scriptPath]: scriptUsingGlobals,
            ...(collection && { "collection/tsconfig.json": collection }),
            ...(contextRoot && { "shared/tsconfig.json": contextRoot }),
        },
        deps,
        async run(t, driver) {
            const opened = {};
            const checkScript = async (situation) => {
                const errors = await t.errorsOf(opened.script);
                const hover = await t.hover(
                    opened.script,
                    scriptUsingGlobals,
                    "setVar",
                );
                const project = await getProject(t, driver, opened.script);

                t.check(
                    kind,
                    `\`bru\` / \`req\` / \`res\` are known in the script, ${situation}`,
                    errors.length === 0 && hover.includes("setVar"),
                    { project, errors, hover },
                );
                t.check("info", `type of \`expect\`, ${situation}`, null, {
                    expectHover: await t.hover(
                        opened.script,
                        scriptUsingGlobals,
                        "expect(1)",
                    ),
                });
            };

            if (withoutBru) {
                opened.script = await t.open(scriptPath);
                await checkScript("without an open Bruno file");

                return;
            }

            if (order[0] === "script") {
                opened.script = await t.open(scriptPath);
                await checkScript("before a Bruno file was opened");
            }

            opened.bru = await t.open(bruPath);
            await t.errorsOf(opened.bru);
            opened.script ??= await t.open(scriptPath);
            await checkScript("while a Bruno file is open");
        },
        ...(tsc && {
            tsc: ["shared", "collection"]
                .filter((folder) =>
                    folder === "shared" ? contextRoot : collection,
                )
                .map((folder) => ({
                    project: `${folder}/tsconfig.json`,
                    check: ({ errors }) => [
                        {
                            kind: "info",
                            description: `errors of \`tsc -p ${folder}/tsconfig.json\``,
                            passed: null,
                            observed: errors.filter(
                                (e) => !e.includes(canaryMessage),
                            ),
                        },
                    ],
                })),
        }),
    };
}

const contextRootScenarios = [
    contextRootScenario({
        id: "a9-control-script-in-collection",
        title: "Control: a script within a collection that lists the mapper, no Bruno file opened",
        collection: collectionConfig,
        scriptPath: "collection/script.js",
        withoutBru: true,
        kind: "control",
    }),
    contextRootScenario({
        id: "a9-own-config",
        title: "The folder has its own config, the collection lists the mapper and includes the folder",
        collection: collectionConfig,
        contextRoot: contextRootConfig(),
        tsc: true,
    }),
    contextRootScenario({
        id: "a9-own-config-tier1",
        title: "The folder has its own config, the collection has none",
        contextRoot: contextRootConfig(),
    }),
    contextRootScenario({
        id: "a9-no-config-tier1",
        title: "No config at all",
    }),
    contextRootScenario({
        id: "a9-no-config",
        title: "No config for the folder, the collection includes it. Script opened first",
        collection: collectionConfig,
        tsc: true,
    }),
    contextRootScenario({
        id: "a9-no-config-bru-first",
        title: "No config for the folder, the collection includes it. Bruno file opened first",
        collection: collectionConfig,
        order: ["bru", "script"],
    }),
    contextRootScenario({
        id: "a9-alternative-types",
        title: "Alternative: the config of the folder lists the definitions of the package in `types`",
        contextRoot: contextRootConfig({
            compilerOptions: { types: [`${mapperPackage}/globals`] },
        }),
        withoutBru: true,
        tsc: true,
    }),
    contextRootScenario({
        id: "a9-alternative-types-in-collection",
        title: "Same alternative, but the type packages are only installed in the collection",
        contextRoot: contextRootConfig({
            compilerOptions: { types: [`${mapperPackage}/globals`] },
        }),
        deps: { collection: "current" },
        withoutBru: true,
        tsc: true,
    }),
    contextRootScenario({
        id: "a9-shipped-types",
        title: "Same alternative with the types shipped with the mapper, no type packages installed",
        contextRoot: contextRootConfig({
            compilerOptions: { types: [`${mapperPackage}/globals-shipped`] },
        }),
        deps: {},
        withoutBru: true,
        tsc: true,
    }),
    contextRootScenario({
        id: "a9-shipped-types-with-bru",
        title: "Same, in a project that also contains Bruno files, the collection has another version of the types",
        contextRoot: contextRootConfig({
            optedIn: true,
            mapperOptions: { declarations: "shipped" },
            compilerOptions: { types: [`${mapperPackage}/globals-shipped`] },
            include: ["**/*", "../collection/**/*"],
        }),
        deps: { collection: "older" },
        tsc: true,
    }),
    contextRootScenario({
        id: "a9-alternative-include-bru",
        title: "Alternative: the config of the folder lists the mapper and includes the collection",
        contextRoot: contextRootConfig({
            optedIn: true,
            include: ["**/*", "../collection/**/*"],
        }),
        withoutBru: true,
        tsc: true,
    }),
];

module.exports = {
    scenarios: [
        ...quickFixScenarios,
        ...allowJsScenarios,
        ...contextRootScenarios,
    ],
};
