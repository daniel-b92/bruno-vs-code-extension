// Turns the content of a `.bru` file into virtual Javascript plus position mappings.
// Deliberately minimal: only what is needed for testing the assumptions of the migration plan.
"use strict";

const fs = require("fs");
const path = require("path");

const VERBATIM = 0;
const ATOM = 1;
const IGNORE = 0;
const ALL_FEATURES = 1048575;
const COMPLETION = 4;
const FORMATTING = 2048;
const AUTO_INSERT = 131072;

/**
 * @param {string} fileName absolute name of the `.bru` file
 * @param {string} content
 * @param {MapperOptions} options
 *
 * @typedef {object} MapperOptions
 * @property {string} [runtimeDefinitionsPath] absolute path of `bruno-runtime.d.ts`, used as it is
 * @property {"var" | "const" | "declareGlobal" | "nocheck" | "shared" | "shipped"} [declarations] how `expect`
 * and `test` are declared (default `var`, like in the plan)
 * @property {string} [typesFolder] only for `shared`: the folder whose types are used in all files (`any` without it)
 * @property {boolean} [omitTsCheck] leaves out `// @ts-check` (assumption 8)
 * @property {boolean} [rewriteRequire] make relative `require` paths relative to the file (default `true`)
 * @property {boolean} [synthesizedErrors] adds synthesized code with type errors (assumption 4)
 * @property {[number, number]} [ignoreSynthesized] adds an "ignore" directive for every unmapped range, also in
 * the supplemental script, with this original start and length (assumption 4)
 * @property {number} [yamlDisabledFeatures] further features to clear in Yaml files (assumption 5)
 */
function transform(fileName, content, options) {
    if (fileName.endsWith(".yml")) {
        return transformYaml(fileName, content, options);
    }

    const runtimeDefinitionsPath =
        options.runtimeDefinitionsPath ??
        path.join(__dirname, "bruno-runtime.d.ts");
    const collectionRoot =
        options.rewriteRequire === false
            ? undefined
            : findCollectionRoot(path.dirname(fileName), "bruno.json");

    let text = options.omitTsCheck ? "" : "// @ts-check\n";
    const mappings = [];

    if (options.synthesizedErrors) {
        // A wrong type and an implicit `any` (the inferred project is `strict`).
        text += "/** @type {number} */ const synthesizedType = true;\n";
        text += "function synthesizedImplicitAny(parameter) {}\n";
    }

    for (const { start, end } of findCodeBlocks(content)) {
        text += ";$bU(async () => {";
        appendBlock(start, end);
        text += "});\n";
    }

    const supplementalText = getSupplementalScript(
        runtimeDefinitionsPath,
        options,
    );

    return {
        text,
        extension: ".js",
        mappings,
        ...ignoreUnmapped(text, mappings, options.ignoreSynthesized),
        supplemental: [
            {
                text: supplementalText,
                extension: ".ts",
                ...ignoreUnmapped(
                    supplementalText,
                    [],
                    options.ignoreSynthesized,
                ),
            },
        ],
    };

    /** Appends the code verbatim, except for relative `require` paths, which are replaced by a single "atom". */
    function appendBlock(start, end) {
        const code = content.slice(start, end);
        let copiedUpTo = 0;

        const relativeRequire =
            /\brequire\(\s*(["'])(\.{1,2}(?:\/[^"'\n]*)?)\1\s*\)/g;

        for (const match of collectionRoot
            ? code.matchAll(relativeRequire)
            : []) {
            const specifier = match[2];
            const specifierStart = match.index + match[0].indexOf(specifier);
            const rewritten = makeRelativeToFile(specifier);

            appendVerbatim(start + copiedUpTo, start + specifierStart);
            mappings.push([
                text.length,
                rewritten.length,
                start + specifierStart,
                specifier.length,
                ATOM,
                ALL_FEATURES & ~COMPLETION,
            ]);
            text += rewritten;
            copiedUpTo = specifierStart + specifier.length;
        }

        appendVerbatim(start + copiedUpTo, end);
    }

    function appendVerbatim(start, end) {
        if (end <= start) {
            return;
        }

        mappings.push([text.length, end - start, start, end - start, VERBATIM]);
        text += content.slice(start, end);
    }

    function makeRelativeToFile(specifier) {
        const relative = path
            .relative(
                path.dirname(fileName),
                path.resolve(collectionRoot, specifier),
            )
            .split(path.sep)
            .join("/");

        return relative.startsWith("..") ? relative : `./${relative}`;
    }
}

/** "Ignore" directives for all ranges of the virtual text that are not covered by a mapping. */
function ignoreUnmapped(text, mappings, originalRange) {
    if (!originalRange) {
        return {};
    }

    const directives = [];
    let end = 0;

    for (const [start, length] of [...mappings, [text.length, 0]]) {
        if (start > end) {
            directives.push([...originalRange, end, start, IGNORE]);
        }
        end = start + length;
    }

    return {
        diagnosticDirectives: {
            unusedExpectDirectiveDiagnostics: [],
            directives,
        },
    };
}

/**
 * Only for assumption 5: the lines of the `code: |-` blocks of a file in a Yaml collection. Yaml files outside of
 * one result in empty text, like in the plan.
 */
function transformYaml(fileName, content, { yamlDisabledFeatures = 0 }) {
    let text = "";
    const mappings = [];

    if (findCollectionRoot(path.dirname(fileName), "opencollection.yml")) {
        const block = /^( *)code: \|-\n((?:\1 .*\n?)+)/gm;

        for (const match of content.matchAll(block)) {
            const start = match.index + match[0].indexOf(match[2]);
            mappings.push([
                text.length,
                match[2].length,
                start,
                match[2].length,
                VERBATIM,
                // The plan clears these two, since formatting the code would break the Yaml.
                ALL_FEATURES &
                    ~(FORMATTING | AUTO_INSERT | yamlDisabledFeatures),
            ]);
            text += match[2];
        }
    }

    return { text, extension: ".js", mappings };
}

function getSupplementalScript(
    runtimeDefinitionsPath,
    { declarations = "var", typesFolder },
) {
    const reference = (file) => `/// <reference path="${file}" />\n`;

    const variables = [
        `expect: typeof import("chai").expect;`,
        `test: typeof import("mocha").test;`,
    ];

    // The types are part of the mapper package, so nothing depends on the collections.
    if (declarations === "shipped") {
        return reference(
            path.join(__dirname, "globals-shipped.d.ts").replaceAll("\\", "/"),
        );
    }

    if (declarations === "shared") {
        return getSharedDeclarations(typesFolder);
    }

    if (declarations === "declareGlobal") {
        return reference(runtimeDefinitionsPath) + declareGlobal(variables);
    }

    const keyword = declarations === "const" ? "const" : "var";

    return [
        declarations === "nocheck" ? "// @ts-nocheck\n" : "",
        reference(runtimeDefinitionsPath),
        ...variables.map((v) => `declare ${keyword} ${v}\n`),
    ].join("");

    /**
     * The alternative to the plan: every file declares exactly the same, based on one folder with type packages
     * that is determined for the whole workspace. Without such a folder, the imports of the plan are used, but
     * errors for them are suppressed.
     */
    function getSharedDeclarations(folder) {
        if (!folder) {
            // The imports are kept, so that automatic type acquisition can still provide the types.
            // Without it, they stay unresolved (i.e. `any`) in all files alike, so the error is suppressed.
            return (
                reference(runtimeDefinitionsPath) +
                declareGlobal(
                    variables.flatMap((v) => ["// @ts-ignore", `var ${v}`]),
                    "",
                )
            );
        }

        const types = `${folder.replaceAll("\\", "/")}/node_modules/@types`;

        return [
            reference(runtimeDefinitionsPath),
            reference(`${types}/chai/index.d.ts`),
            reference(`${types}/mocha/index.d.ts`),
            declareGlobal([
                "expect: Chai.ExpectStatic;",
                "test: Mocha.TestFunction;",
            ]),
        ].join("");
    }

    /** Also declares globals, if `moduleDetection` is `force`. */
    function declareGlobal(lines, keyword = "var ") {
        return `export {};
declare global {
${lines.map((line) => `    ${keyword}${line}\n`).join("")}}
`;
    }
}

/** Returns the offsets of the content of the script blocks (without the brackets). */
function findCodeBlocks(content) {
    const blocks = [];
    const opening = /^(?:script:pre-request|script:post-response|tests) \{/gm;

    for (const match of content.matchAll(opening)) {
        const start = match.index + match[0].length;
        const closing = /^\}/m.exec(content.slice(start));

        blocks.push({
            start,
            end: closing ? start + closing.index : content.length,
        });
    }

    return blocks;
}

function findCollectionRoot(folder, rootFile) {
    if (fs.existsSync(path.join(folder, rootFile))) {
        return folder;
    }

    const parent = path.dirname(folder);

    return parent === folder ? undefined : findCollectionRoot(parent, rootFile);
}

module.exports = { transform };
