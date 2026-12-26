import { describe, it, expect } from "@jest/globals";
import {
    createLanguageServiceWithPlugin,
    getCompletionNames,
    getSemanticDiagnosticCodes,
    helperModule,
    removeCursor,
} from "./_testingUtils";
import {
    grpcBruTypeNames,
    grpcObjectVariableName,
    wrapperVariableNames,
} from "./runtimeDefinitions/getRuntimeDefinitionsFileContent";

describe("handling of code blocks like Javascript", () => {
    describe.each([
        {
            format: "bru",
            collectionRootFile: {
                name: "bruno.json",
                content: '{ "type": "collection" }',
            },
            requestFile: "/collection/requests/request.bru",
            createRequestFileContent: (codeLines: string[]) =>
                `meta {\n  name: request\n}\n\nscript:pre-request {\n${codeLines.map((line) => `  ${line}\n`).join("")}}\n`,
        },
        {
            format: "yaml",
            collectionRootFile: {
                name: "opencollection.yml",
                content: "opencollection: 1.0.0\n",
            },
            requestFile: "/collection/requests/request.yml",
            createRequestFileContent: (codeLines: string[]) =>
                `info:\n  name: request\nruntime:\n  scripts:\n    - type: before-request\n      code: |-\n${codeLines.map((line) => `        ${line}\n`).join("")}`,
        },
    ])(
        "for $format files",
        ({ collectionRootFile, requestFile, createRequestFileContent }) => {
            const getSemanticDiagnosticCodes = (codeLines: string[]) =>
                createLanguageServiceWithPlugin({
                    [`/collection/${collectionRootFile.name}`]:
                        collectionRootFile.content,
                    "/collection/lib/helper.js": helperModule,
                    [requestFile]: createRequestFileContent(codeLines),
                })
                    .getSemanticDiagnostics(requestFile)
                    .map(({ code }) => code);

            it("respects JSDoc types", () => {
                expect(
                    getSemanticDiagnosticCodes([
                        "/** @type {number} */",
                        'const text = "text";',
                    ]),
                ).toEqual([2_322]); // Type 'string' is not assignable to type 'number'.
            });

            it("resolves modules relative to the collection root folder", () => {
                // The request file is not located in the collection root folder.
                expect(
                    getSemanticDiagnosticCodes([
                        'const lib = require("./lib/helper");',
                        "lib.helper();",
                        "lib.missing();",
                    ]),
                ).toEqual([2_339]); // Property 'missing' does not exist on type '{ helper: () => number; }'.
            });
        },
    );
});

describe("inbuilt runtime definitions", () => {
    describe.each([
        {
            format: "bru",
            collectionRootFile: {
                name: "bruno.json",
                content: '{ "type": "collection" }',
            },
            requestFile: "/collection/requests/request.bru",
            createRequestFileContent: (codeLines: string[]) =>
                `meta {\n  name: request\n}\n\nscript:pre-request {\n${codeLines.map((line) => `  ${line}\n`).join("")}}\n`,
        },
        {
            format: "yaml",
            collectionRootFile: {
                name: "opencollection.yml",
                content: "opencollection: 1.0.0\n",
            },
            requestFile: "/collection/requests/request.yml",
            createRequestFileContent: (codeLines: string[]) =>
                `info:\n  name: request\nruntime:\n  scripts:\n    - type: before-request\n      code: |-\n${codeLines.map((line) => `        ${line}\n`).join("")}`,
        },
    ])(
        "for $format files",
        ({ collectionRootFile, requestFile, createRequestFileContent }) => {
            it("provides the types of the objects that are available at runtime", () => {
                const fileContent = createRequestFileContent([
                    "/** @type {number} */",
                    'const value = bru.getEnvVar("a");',
                    "const name = bru.getEnvName();",
                    "const url = req.getUrl();",
                    "const method = req.getMethod();",
                    "bru.missing();",
                ]);

                const diagnostics = createLanguageServiceWithPlugin({
                    [`/collection/${collectionRootFile.name}`]:
                        collectionRootFile.content,
                    [requestFile]: fileContent,
                }).getSemanticDiagnostics(requestFile);

                // `bru.getEnvVar` returns `any`.
                expect(
                    diagnostics.map(({ code, start, length }) => ({
                        code,
                        text: fileContent.substring(start!, start! + length!),
                    })),
                ).toEqual([
                    // Property 'missing' does not exist on the type of 'bru'.
                    { code: 2_339, text: "missing" },
                ]);
            });
        },
    );

    it("provides the types of the objects that are available at runtime for Javascript files within a collection", () => {
        const scriptFile = "/collection/scripts/script.js";

        expect(
            getSemanticDiagnosticCodes(
                {
                    "/collection/bruno.json": '{ "type": "collection" }',
                    [scriptFile]: "// @ts-check\nbru.getEnvVar(1);\n",
                },
                scriptFile,
            ),
        ).toEqual([2_345]); // Argument of type 'number' is not assignable to parameter of type 'string'.
    });

    it("accepts all documented ways of calling functions with overloads, optional parameters or nested result objects", () => {
        const scriptFile = "/collection/scripts/script.js";
        const code = [
            "// @ts-check",
            'req.headerList.has("a");',
            'req.headerList.has({ key: "a" });',
            'res.headerList.has("a", "b");',
            "const jar = bru.cookies.jar();",
            'jar.setCookie("https://a.b", "name", "value").then(() => {});',
            "jar.clear().then(() => {});",
            'jar.setCookie("https://a.b", { key: "name", value: "value" });',
            'jar.hasCookie("https://a.b", "name");',
            'jar.hasCookie("https://a.b", "name", (err, exists) => {});',
            'bru.cookies.has("a", "b");',
            'bru.runner.iterationData.get("a");',
            "bru.runner.iterationData.get();",
            'bru.runner.iterationData.has("a");',
            'res("data.items[0].id").toString();',
            'res("items[?].id", (item) => item.id > 1);',
            'res("a[?].b[?]", { id: 1 }, (item) => item.id);',
            "res.status.toFixed();",
            "const size = res.getSize().header;",
            "async function check() {",
            "    const testResults = await bru.getTestResults();",
            "    const assertionResults = await bru.getAssertionResults();",
            "    return [testResults.summary.failed, testResults.results[0].description, assertionResults.results[0].lhsExpr];",
            "}",
            'req.getExecutionMode() === "cli";',
            "// Not part of the results:",
            "res.getSize().headers;",
        ];

        expect(
            getSemanticDiagnosticCodes(
                {
                    "/collection/bruno.json": '{ "type": "collection" }',
                    [scriptFile]: code.join("\n"),
                },
                scriptFile,
            ),
        ).toEqual([2_551]); // Property 'headers' does not exist on type '{ header: number; body: number; total: number; }'. Did you mean 'header'?
    });

    it("resolves `chai` and `mocha` from the `node_modules` of the collection", () => {
        const scriptFile = "/collection/scripts/script.js";

        expect(
            getSemanticDiagnosticCodes(
                {
                    "/collection/bruno.json": '{ "type": "collection" }',
                    "/collection/node_modules/@types/chai/index.d.ts":
                        "export function expect(value: unknown): { isChai: true };",
                    "/collection/node_modules/@types/mocha/index.d.ts":
                        "export function test(name: string): void;",
                    [scriptFile]:
                        "// @ts-check\n/** @type {number} */\nconst a = expect(1);\ntest(1);\n",
                },
                scriptFile,
            ),
        ).toEqual([2_322, 2_345]);
    });

    it("supports multiple collections in the same project", () => {
        const files = {
            "/collection1/bruno.json": '{ "type": "collection" }',
            "/collection1/request.bru":
                "script:pre-request {\n  bru.getEnvVar(1);\n}\n",
            "/collection2/bruno.json": '{ "type": "collection" }',
            "/collection2/request.bru":
                "script:pre-request {\n  bru.getEnvVar(2);\n}\n",
        };

        expect(
            getSemanticDiagnosticCodes(files, "/collection1/request.bru"),
        ).toEqual([2_345]);
        expect(
            getSemanticDiagnosticCodes(files, "/collection2/request.bru"),
        ).toEqual([2_345]);
    });

    it("ignores temporary files from older versions of the extension", () => {
        const scriptFile = "/collection/scripts/script.js";
        const files = {
            "/collection/bruno.json": '{ "type": "collection" }',
            // Same structure as the files that were created by older versions (the objects are assigned to the global object).
            "/collection/__temp_bru_reference.js":
                "const bru = { getEnvVar: (/** @type {number} */ name) => name };\nglobalThis.bru = bru;\n",
            [scriptFile]: '// @ts-check\nbru.getEnvVar("a");\n',
        };

        expect(getSemanticDiagnosticCodes(files, scriptFile)).toEqual([]);
    });

    it("does not provide the types of the objects that are available at runtime for files outside of collections", () => {
        const scriptFile = "/other/script.js";
        const languageService = createLanguageServiceWithPlugin({
            "/collection/bruno.json": '{ "type": "collection" }',
            [scriptFile]: "// @ts-check\nbru.getEnvVar(1);\n",
        });

        expect(
            languageService
                .getSemanticDiagnostics(scriptFile)
                .map(({ code }) => code),
        ).toEqual([2_304]); // Cannot find name 'bru'.
    });

    it("does not include the virtual file with the definitions in the results for navigation for files outside of collections in the same project", () => {
        const scriptFile = "/other/script.js";
        const { content, position } = removeCursor("bru.getEnv§Var('a');\n");
        const languageService = createLanguageServiceWithPlugin({
            "/collection/bruno.json": '{ "type": "collection" }',
            "/collection/request.bru": "script:pre-request {\n}\n",
            [scriptFile]: content,
        });

        expect(
            languageService.getDefinitionAtPosition(scriptFile, position),
        ).toEqual([]);
        expect(
            languageService
                .findReferences(scriptFile, position)
                ?.flatMap(({ references }) => references)
                .map(({ fileName }) => fileName),
        ).toEqual([]);
    });

    it("does not suggest the declarations for wrapping code blocks in files outside of collections in the same project", () => {
        const scriptFile = "/other/script.js";
        const { content, position } = removeCursor(
            "/** @type {§} */\nconst value = 1;\n",
        );
        const languageService = createLanguageServiceWithPlugin({
            "/collection/bruno.json": '{ "type": "collection" }',
            "/collection/request.bru": "script:pre-request {\n}\n",
            [scriptFile]: content,
        });
        const names = getCompletionNames(languageService, scriptFile, position);

        expect(names).toContain("PropertyKey");
        expect(
            names.filter((name) =>
                [
                    ...Object.values(grpcBruTypeNames),
                    ...Object.values(wrapperVariableNames),
                    grpcObjectVariableName,
                ].includes(name),
            ),
        ).toEqual([]);
    });

    it("does not include the virtual file with the definitions in the results for navigation", () => {
        const requestFile = "/collection/request.bru";
        const content = "script:pre-request {\n  bru.getEnvVar('a');\n}\n";
        const languageService = createLanguageServiceWithPlugin({
            "/collection/bruno.json": '{ "type": "collection" }',
            [requestFile]: content,
        });

        expect(
            languageService.getDefinitionAtPosition(
                requestFile,
                content.indexOf("getEnvVar"),
            ),
        ).toEqual([]);
    });

    it.each([
        {
            fileName: "/collection/request.bru",
            content: "script:pre-request {\n  bru.setEnvVar();\n}\n",
        },
        {
            fileName: "/yamlCollection/request.yml",
            content:
                "info:\n  name: request\nruntime:\n  scripts:\n    - type: before-request\n      code: |-\n        bru.setEnvVar();\n",
        },
        ...[
            "/collection/script.js",
            "/collection/script.cjs",
            "/collection/script.ts",
            "/other/script.js",
        ].map((fileName) => ({
            fileName,
            content: "// @ts-check\nbru.setEnvVar();\n",
        })),
    ])(
        "does not link to the virtual file with the definitions in diagnostics for `$fileName`",
        ({ fileName, content }) => {
            expect(
                getLinkedFilesPerDiagnostic(
                    {
                        "/collection/bruno.json": '{ "type": "collection" }',
                        "/collection/other.bru": "script:pre-request {\n}\n",
                        "/yamlCollection/opencollection.yml":
                            "opencollection: 1.0.0\n",
                        [fileName]: content,
                    },
                    fileName,
                ),
            ).toEqual([{ code: 2_554, linkedFiles: undefined }]); // Expected 2 arguments, but got 0.
        },
    );

    it("keeps links to files that exist in diagnostics", () => {
        const scriptFile = "/other/first.js";

        expect(
            getLinkedFilesPerDiagnostic(
                {
                    "/collection/bruno.json": '{ "type": "collection" }',
                    "/collection/request.bru": "script:pre-request {\n}\n",
                    [scriptFile]: "// @ts-check\nconst bru = 1;\n",
                    "/other/second.js": "// @ts-check\nconst bru = 2;\n",
                },
                scriptFile,
            ),
        ).toEqual([{ code: 2_451, linkedFiles: ["/other/second.js"] }]); // Cannot redeclare block-scoped variable 'bru'.
    });
});

function getLinkedFilesPerDiagnostic(
    files: Record<string, string>,
    fileName: string,
) {
    return createLanguageServiceWithPlugin(files)
        .getSemanticDiagnostics(fileName)
        .map(({ code, relatedInformation }) => ({
            code,
            linkedFiles: relatedInformation?.map(({ file }) => file?.fileName),
        }));
}
