import { describe, it, expect } from "@jest/globals";
import * as ts from "typescript/lib/tsserverlibrary";
import {
    createLanguageServiceWithPlugin,
    getCompletionNames,
    getDiagnosticTexts,
} from "./_testingUtils";
import { redeclaredRuntimeObjectDiagnosticCode } from "./diagnostics/getDiagnosticsForRedeclaredRuntimeObjects";

describe("handling of code blocks in bru files", () => {
    const collectionFiles = {
        "/collection/bruno.json": '{ "type": "collection" }',
    };
    const requestFile = "/collection/request.bru";
    const requestBlocks = `meta {
  name: request
  type: http
  seq: 1
}

get {
  url: https://example.com/api/users/1
  body: none
  auth: none
}

headers {
  Content-Type: application/json
}
`;

    it("does not report syntax errors for the content outside of code blocks", () => {
        const languageService = createLanguageServiceWithPlugin({
            ...collectionFiles,
            [requestFile]: `${requestBlocks}
docs {
  This is not code: {
}
`,
        });

        expect(languageService.getSyntacticDiagnostics(requestFile)).toEqual(
            [],
        );
        expect(languageService.getSemanticDiagnostics(requestFile)).toEqual([]);
    });

    it("reports diagnostics at the positions within the original file", () => {
        const content = `${requestBlocks}
script:pre-request {
  const a = 1;
  valeu;
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([{ code: 2_304, text: "valeu" }]);
    });

    it("only reports diagnostics within code blocks for files with uppercase letters in the extension", () => {
        const fileName = "/collection/request.BRU";
        const content = `${requestBlocks}
script:pre-request {
  valeu;
}
`;
        const languageService = createLanguageServiceWithPlugin({
            ...collectionFiles,
            [fileName]: content,
        });

        expect(getDiagnosticTexts(languageService, fileName, content)).toEqual([
            { code: 2_304, text: "valeu" },
        ]);
        expect(languageService.getSuggestionDiagnostics(fileName)).toEqual([]);
    });

    it("allows top-level `await` and `return` in code blocks", () => {
        const content = `${requestBlocks}
script:pre-request {
  await bru.sleep(1);
  return;
}

tests {
  await bru.sleep(1);
  return;
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([]);
    });

    it("still reports `await` within non-async functions", () => {
        const content = `${requestBlocks}
script:pre-request {
  function sleep() {
    await bru.sleep(1);
  }
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([{ code: 1_308, text: "await" }]);
    });

    it("still reports `await` within initializers of class fields", () => {
        const content = `${requestBlocks}
script:pre-request {
  class A {
    p = await bru.sleep(1);
  }
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([{ code: 1_308, text: "await" }]);
    });

    it("allows `await` within computed names of class members", () => {
        const content = `${requestBlocks}
script:pre-request {
  class A {
    [await Promise.resolve("p")]() {}
  }
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([]);
    });

    it("scopes the declarations of each code block separately", () => {
        const content = `${requestBlocks}
script:pre-request {
  const a = 1;
  var b = 1;
}

script:post-response {
  const a = 2;
  var b = 2;
}

tests {
  const a = 3;
  var b = 3;
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([]);
    });

    it("reports the usage of `res` in a pre-request block, but not the usage of `req` in any block", () => {
        const content = `${requestBlocks}
script:pre-request {
  res.status;
  req.getUrl();
}

assert {
  res.status: eq 200
  res.body.message: isString
}

script:post-response {
  req.getUrl();
  res.status;
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([
            // 'res' is possibly 'undefined'.
            { code: 18_048, text: "res" },
        ]);
    });

    it("only provides the parts of `bru` that are available in a code block of a gRPC request", () => {
        const content = `meta {
  name: request
  type: grpc
  seq: 1
}

grpc {
  url: localhost:50051
  method: /example.Greeter/SayHello
  methodType: unary
}

script:grpc:before-call-start {
  bru.grpc.request.url;
  bru.grpc.response.statusCode;
}

script:grpc:after-call-end {
  bru.grpc.response.statusCode;
  bru.grpc.request.url;
  bru.cookies.jar();
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([
            // Property 'response' does not exist on type '{ request: ... }'.
            { code: 2_339, text: "response" },
            // Property 'cookies' does not exist on type 'Omit<typeof bru, "cookies" | "runner"> & ...'.
            { code: 2_339, text: "cookies" },
        ]);
    });

    it("reports the usage of `req` and `res` in code blocks of a gRPC request", () => {
        const content = `meta {
  name: request
  type: grpc
  seq: 1
}

tests {
  req.getUrl();
}

script:grpc:before-call-start {
  req.getUrl();
}

script:grpc:after-call-end {
  res.status;
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([
            // 'req' / 'res' is possibly 'undefined'.
            { code: 18_048, text: "req" },
            { code: 18_048, text: "req" },
            { code: 18_048, text: "res" },
        ]);
    });

    it("does not provide `bru.grpc` for requests that are not gRPC requests", () => {
        const content = `${requestBlocks}
script:pre-request {
  bru.grpc.request.url;
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([
            // Property 'grpc' does not exist on type ...
            { code: 2_339, text: "grpc" },
        ]);
    });

    it("does not provide `bru.grpc` in a `tests` block of a gRPC request that directly follows another code block", () => {
        const content = `meta {
  name: request
  type: grpc
  seq: 1
}

script:grpc:after-call-end {
  bru.grpc.response.statusCode;
}

tests {
  bru.grpc.response.statusCode;
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([{ code: 2_339, text: "grpc" }]);
    });

    it("keeps shadowing the other objects in a code block of a gRPC request that redeclares one of them", () => {
        const content = `meta {
  name: request
  type: grpc
  seq: 1
}

script:grpc:before-call-start {
  const res = 1;
  bru.grpc.response;
  req.getUrl();
}

script:grpc:after-call-end {
  const bru = 1;
  res.status;
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([
            { code: 2_339, text: "response" },
            { code: 18_048, text: "req" },
            { code: 18_048, text: "res" },
            { code: redeclaredRuntimeObjectDiagnosticCode, text: "res" },
            { code: redeclaredRuntimeObjectDiagnosticCode, text: "bru" },
        ]);
    });

    it("shadows the unavailable objects for a code block that directly follows another code block", () => {
        const content = `script:post-response {
  req.getUrl();
}

script:pre-request {
  req.getUrl();
  res.status;
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([{ code: 18_048, text: "res" }]);
    });

    it("allows top-level `await` in a `tests` block that only has little space in front of it", () => {
        const content = `script:pre-request {
  const a = 1;
}

tests {
  const status = await Promise.resolve(res.status);
  for await (const value of [status]) {
    status + value;
  }
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([]);
    });

    it("still reports `await` within non-async functions of a `tests` block that only has little space in front of it", () => {
        const content = `script:pre-request {
  const a = 1;
}

tests {
  function sleep() {
    await Promise.resolve();
  }
  const values = [1].map((value) => {
    for await (const other of [value]) {
      other;
    }
  });
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([
            { code: 1_308, text: "await" },
            { code: 1_103, text: "await" },
        ]);
    });

    it.each([
        { declaration: "const res = 1;", usage: "res.toFixed();" },
        { declaration: "let res = 1;", usage: "res.toFixed();" },
        { declaration: "var res = 1;", usage: "res.toFixed();" },
        { declaration: "function res() {}", usage: "res();" },
        { declaration: "class res {}", usage: "new res();" },
        { declaration: "const { res } = { res: 1 };", usage: "res.toFixed();" },
        { declaration: "const [, res] = [0, 1];", usage: "res.toFixed();" },
        {
            declaration: "if (true) { var res = 1; }",
            usage: "res.toFixed();",
        },
    ])(
        "only shows a warning for redeclaring `res` in a pre-request block with '$declaration'",
        ({ declaration, usage }) => {
            const content = `${requestBlocks}
script:pre-request {
  ${declaration}
  ${usage}
}
`;

            expect(
                getDiagnosticTexts(
                    createLanguageServiceWithPlugin({
                        ...collectionFiles,
                        [requestFile]: content,
                    }),
                    requestFile,
                    content,
                ),
            ).toEqual([
                { code: redeclaredRuntimeObjectDiagnosticCode, text: "res" },
            ]);
        },
    );

    it("shows warnings for redeclaring `bru`, `req` and `res` in any code block", () => {
        const content = `${requestBlocks}
script:post-response {
  const res = 1;
  const { req } = { req: 1 };
}

tests {
  var bru = 1;
}
`;
        const languageService = createLanguageServiceWithPlugin({
            ...collectionFiles,
            [requestFile]: content,
        });

        expect(
            getDiagnosticTexts(languageService, requestFile, content),
        ).toEqual([
            { code: redeclaredRuntimeObjectDiagnosticCode, text: "res" },
            { code: redeclaredRuntimeObjectDiagnosticCode, text: "req" },
            { code: redeclaredRuntimeObjectDiagnosticCode, text: "bru" },
        ]);
        expect(
            languageService
                .getSemanticDiagnostics(requestFile)
                .map(({ category }) => category),
        ).toEqual([
            ts.DiagnosticCategory.Warning,
            ts.DiagnosticCategory.Warning,
            ts.DiagnosticCategory.Warning,
        ]);
    });

    it("does not show a warning for declarations of `res` in nested functions or blocks of a pre-request block", () => {
        const content = `${requestBlocks}
script:pre-request {
  function getStatus() {
    var res = { status: 200 };
    return res.status;
  }
  {
    const res = 1;
  }
  res.status;
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([
            // 'res' is possibly 'undefined'.
            { code: 18_048, text: "res" },
        ]);
    });

    it("shows a warning for redeclaring `bru` at the end of an unclosed code block", () => {
        const content = "script:pre-request {\n  const bru";
        const languageService = createLanguageServiceWithPlugin({
            ...collectionFiles,
            [requestFile]: content,
        });

        expect(
            getDiagnosticTexts(languageService, requestFile, content),
        ).toContainEqual({
            code: redeclaredRuntimeObjectDiagnosticCode,
            text: "bru",
        });
    });

    it("only shows a warning for redeclaring `bru` in a code block of a gRPC request", () => {
        const content = `meta {
  name: request
  type: grpc
  seq: 1
}

script:grpc:before-call-start {
  const bru = { value: 1 };
  bru.value;
}

script:grpc:after-call-end {
  bru.grpc.response.statusCode;
}
`;

        expect(
            getDiagnosticTexts(
                createLanguageServiceWithPlugin({
                    ...collectionFiles,
                    [requestFile]: content,
                }),
                requestFile,
                content,
            ),
        ).toEqual([
            { code: redeclaredRuntimeObjectDiagnosticCode, text: "bru" },
        ]);
    });

    it("does not leak `var` declarations of a `tests` block into other files", () => {
        const otherFile = "/collection/other.bru";
        const content = `script:pre-request {
  const a = 1;
}

tests {
  var count = res.status;
}
`;
        const otherContent = `script:pre-request {
  const a = 1;
}

tests {
  var count = "none";
}
`;
        const languageService = createLanguageServiceWithPlugin({
            ...collectionFiles,
            [requestFile]: content,
            [otherFile]: otherContent,
        });

        expect(
            getDiagnosticTexts(languageService, requestFile, content),
        ).toEqual([]);
        expect(
            getDiagnosticTexts(languageService, otherFile, otherContent),
        ).toEqual([]);
    });

    it("provides completions and hovers at the end of an unclosed code block", () => {
        const content = "script:pre-request {\n  bru.getEnvName";
        const languageService = createLanguageServiceWithPlugin({
            ...collectionFiles,
            [requestFile]: content,
        });

        expect(
            getCompletionNames(languageService, requestFile, content.length),
        ).toEqual(expect.arrayContaining(["getEnvName", "getEnvVar"]));
        expect(
            languageService
                .getQuickInfoAtPosition(requestFile, content.length)
                ?.displayParts?.map(({ text }) => text)
                .join(""),
        ).toContain("getEnvName: () => string");
    });

    it("provides signature help at the end of an unclosed code block", () => {
        const content = "script:pre-request {\n  bru.getEnvVar(";
        const languageService = createLanguageServiceWithPlugin({
            ...collectionFiles,
            [requestFile]: content,
        });

        expect(
            languageService
                .getSignatureHelpItems(requestFile, content.length, {})
                ?.items.map(({ parameters }) => parameters.length),
        ).toEqual([1]);
    });

    it("does not provide completions after the closing bracket at the end of the file", () => {
        const content = "script:pre-request {\n  bru.getEnvName();\n}";
        const languageService = createLanguageServiceWithPlugin({
            ...collectionFiles,
            [requestFile]: content,
        });

        expect(
            languageService.getCompletionsAtPosition(
                requestFile,
                content.length,
                {},
            ),
        ).toBeUndefined();
    });

    it("does not suggest the variables that are used for wrapping code blocks", () => {
        const content = "script:pre-request {\n  \n}\n";
        const languageService = createLanguageServiceWithPlugin({
            ...collectionFiles,
            [requestFile]: content,
        });

        const names = getCompletionNames(
            languageService,
            requestFile,
            content.indexOf("\n}") - 1,
        );

        expect(names).toContain("bru");
        expect(names.filter((name) => name.startsWith("$"))).toEqual([]);
    });

    it("does not provide formatting edits", () => {
        const requestFileContent = `${requestBlocks}
script:pre-request {
const a   = 1;
}
`;
        const languageService = createLanguageServiceWithPlugin({
            ...collectionFiles,
            [requestFile]: requestFileContent,
        });

        expect(
            languageService.getFormattingEditsForDocument(
                requestFile,
                ts.getDefaultFormatCodeSettings(),
            ),
        ).toEqual([]);
    });
});
