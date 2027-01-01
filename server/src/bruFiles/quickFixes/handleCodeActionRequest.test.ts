import { describe, it, expect } from "@jest/globals";
import { Diagnostic } from "vscode-languageserver";
import { TextDocument } from "vscode-languageserver-textdocument";
import { CollectionFormat } from "@global_shared";
import { createItemProviderStub } from "@global_shared/_testingUtils";
import { TypedCollectionItemProvider } from "../../shared";
import { determineDiagnosticsForRequestFile } from "../diagnostics/requestFiles/determineDiagnosticsForRequestFile";
import { RelevantWithinAssertBlockDiagnosticCode } from "../diagnostics/shared/diagnosticCodes/relevantWithinAssertBlockDiagnosticCodeEnum";
import { RelatedFilesDiagnosticsHelper } from "../diagnostics/shared/helpers/relatedFilesDiagnosticsHelper";
import { handleCodeActionRequest } from "./handleCodeActionRequest";
import { NonBlockSpecificDiagnosticCode } from "../diagnostics/shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";

const uri = "file:///collection/request.bru";

describe("handleCodeActionRequest", () => {
    describe("query params", () => {
        it("keeps annotations with each occurrence of a query key", () => {
            const url = "https://example.com?b=3&a=4&a=5";
            const block =
                "params:query {\n  @description('first')\n  a: 1\n  b: 3\n  @description('second')\n  a: 2\n  @description('off')\n  ~a: 0\n}";
            const content = getRequestFile(url, block);
            const actions = getActions(
                content,
                NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
            );

            expect(actions).toHaveLength(2);
            expect(applyAction(content, actions[0])).toEqual(
                getRequestFile("https://example.com?a=1&b=3&a=2", block),
            );
            expect(applyAction(content, actions[1])).toEqual(
                getRequestFile(
                    url,
                    "params:query {\n  b: 3\n  @description('first')\n  a: 4\n  @description('second')\n  a: 5\n  @description('off')\n  ~a: 0\n}",
                ),
            );
        });

        it("offers both directions if the URL does not match the query params block", () => {
            const content = getRequestFile(
                "https://example.com?a=1&b=2",
                "params:query {\n  a: 1\n  c: 3\n}",
            );

            const actions = getActions(
                content,
                NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
            );

            expect(actions.map(({ title }) => title)).toEqual([
                "Update URL to match 'params:query' block",
                "Update 'params:query' block to match URL",
            ]);
            expect(applyAction(content, actions[0])).toEqual(
                getRequestFile(
                    "https://example.com?a=1&c=3",
                    "params:query {\n  a: 1\n  c: 3\n}",
                ),
            );
            expect(applyAction(content, actions[1])).toEqual(
                getRequestFile(
                    "https://example.com?a=1&b=2",
                    "params:query {\n  a: 1\n  b: 2\n}",
                ),
            );
        });

        it("keeps disabled entries when updating the query params block", () => {
            const content = getRequestFile(
                "https://example.com?a=1",
                "params:query {\n  b: 2\n  ~c: 3\n}",
            );

            const [, updateBlock] = getActions(
                content,
                NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
            );

            expect(applyAction(content, updateBlock)).toEqual(
                getRequestFile(
                    "https://example.com?a=1",
                    "params:query {\n  a: 1\n  ~c: 3\n}",
                ),
            );
        });

        it("removes all enabled entries from the query params block if the URL has no query params", () => {
            const content = getRequestFile(
                "https://example.com",
                "params:query {\n  a: 1\n  ~b: 2\n}",
            );

            const [, updateBlock] = getActions(
                content,
                NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
            );

            expect(applyAction(content, updateBlock)).toEqual(
                getRequestFile(
                    "https://example.com",
                    "params:query {\n  ~b: 2\n}",
                ),
            );
        });

        it("keeps the values from the URL as they are written and fills an empty query params block", () => {
            const content = getRequestFile(
                "https://example.com?a=b%20c&d",
                "params:query {\n}",
            );

            const [updateBlock] = getActions(
                content,
                NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
            );

            expect(applyAction(content, updateBlock)).toEqual(
                getRequestFile(
                    "https://example.com?a=b%20c&d",
                    "params:query {\n  a: b%20c\n  d: \n}",
                ),
            );
        });

        it("offers to remove the query params from the URL or to add the missing query params block", () => {
            const content = getRequestFile("https://example.com?a=1&b=2");

            const actions = getActions(
                content,
                NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
            );

            expect(actions.map(({ title }) => title)).toEqual([
                "Remove query params from URL",
                "Update 'params:query' block to match URL",
            ]);
            expect(applyAction(content, actions[0])).toEqual(
                getRequestFile("https://example.com"),
            );
            expect(applyAction(content, actions[1])).toEqual(
                getRequestFile(
                    "https://example.com?a=1&b=2",
                    "params:query {\n  a: 1\n  b: 2\n}",
                ),
            );
        });

        it("removes the whole query params block if no entries would be left", () => {
            const content = `${getRequestFile(
                "https://example.com",
                "params:query {\n  a: 1\n  b: 2\n}",
            )}\nbody:json {\n  {}\n}\n`;

            const [, updateBlock] = getActions(
                content,
                NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
            );

            expect(applyAction(content, updateBlock)).toEqual(
                `${getRequestFile("https://example.com")}\nbody:json {\n  {}\n}\n`,
            );
        });

        it("removes the whole query params block if it is the last block of the file", () => {
            const content = getRequestFile(
                "https://example.com",
                "params:query {\n  a: 1\n}",
            );

            const [, updateBlock] = getActions(
                content,
                NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
            );

            expect(applyAction(content, updateBlock)).toEqual(
                getRequestFile("https://example.com"),
            );
        });

        it("uses the line break style of the file", () => {
            const content = getRequestFile("https://example.com?a=1").replace(
                /\n/g,
                "\r\n",
            );

            const [, action] = getActions(
                content,
                NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
            );

            expect(applyAction(content, action)).toEqual(
                getRequestFile(
                    "https://example.com?a=1",
                    "params:query {\n  a: 1\n}",
                ).replace(/\n/g, "\r\n"),
            );
        });

        it("updates the URL without quotes and the block with quotes for quoted query param names", () => {
            const content = getRequestFile(
                "https://example.com?filter:name=x&b=2",
                'params:query {\n  "filter:name": x\n  c: 3\n}',
            );

            const actions = getActions(
                content,
                NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
            );

            expect(applyAction(content, actions[0])).toEqual(
                getRequestFile(
                    "https://example.com?filter:name=x&c=3",
                    'params:query {\n  "filter:name": x\n  c: 3\n}',
                ),
            );
            expect(applyAction(content, actions[1])).toEqual(
                getRequestFile(
                    "https://example.com?filter:name=x&b=2",
                    'params:query {\n  "filter:name": x\n  b: 2\n}',
                ),
            );
        });

        it("quotes query param names that need quotes when adding the missing block", () => {
            const content = getRequestFile(
                "https://example.com?filter:name=x&a b=1&{{name}}=2",
            );

            const [, updateBlock] = getActions(
                content,
                NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
            );

            expect(applyAction(content, updateBlock)).toEqual(
                getRequestFile(
                    "https://example.com?filter:name=x&a b=1&{{name}}=2",
                    'params:query {\n  "filter:name": x\n  "a b": 1\n  "{{name}}": 2\n}',
                ),
            );
        });

        it("offers no fixes if the query params block is not a valid dictionary block", () => {
            const content = getRequestFile(
                "https://example.com?a=1",
                "params:query {\n  a: 1\n  some invalid line\n}",
            );

            expect(
                getActions(
                    content,
                    NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
                ),
            ).toEqual([]);
        });

        it("keeps the fragment when updating the URL and does not read it as part of a query param when updating the block", () => {
            const content = getRequestFile(
                "https://example.com?a=1&b=2#top",
                "params:query {\n  a: 1\n  c: 3\n}",
            );

            const actions = getActions(
                content,
                NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
            );

            expect(actions.map(({ title }) => title)).toEqual([
                "Update URL to match 'params:query' block",
                "Update 'params:query' block to match URL",
            ]);
            expect(applyAction(content, actions[0])).toEqual(
                getRequestFile(
                    "https://example.com?a=1&c=3#top",
                    "params:query {\n  a: 1\n  c: 3\n}",
                ),
            );
            expect(applyAction(content, actions[1])).toEqual(
                getRequestFile(
                    "https://example.com?a=1&b=2#top",
                    "params:query {\n  a: 1\n  b: 2\n}",
                ),
            );
        });

        it("writes the query params before the fragment and keeps it when removing them from the URL", () => {
            const contentWithoutQueryParams = getRequestFile(
                "https://example.com#top",
                "params:query {\n  a: 1\n}",
            );
            const [updateUrl] = getActions(
                contentWithoutQueryParams,
                NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
            );

            expect(applyAction(contentWithoutQueryParams, updateUrl)).toEqual(
                getRequestFile(
                    "https://example.com?a=1#top",
                    "params:query {\n  a: 1\n}",
                ),
            );

            const contentWithoutBlock = getRequestFile(
                "https://example.com?a=1#top",
            );
            const actions = getActions(
                contentWithoutBlock,
                NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
            );

            expect(actions.map(({ title }) => title)).toEqual([
                "Remove query params from URL",
                "Update 'params:query' block to match URL",
            ]);
            expect(applyAction(contentWithoutBlock, actions[0])).toEqual(
                getRequestFile("https://example.com#top"),
            );
            expect(applyAction(contentWithoutBlock, actions[1])).toEqual(
                getRequestFile(
                    "https://example.com?a=1#top",
                    "params:query {\n  a: 1\n}",
                ),
            );
        });

        it("does not offer to update the URL if the value of an enabled entry contains a '#'", () => {
            const content = getRequestFile(
                "https://example.com?a=b",
                "params:query {\n  a: b#c\n}",
            );

            const actions = getActions(
                content,
                NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
            );

            expect(actions.map(({ title }) => title)).toEqual([
                "Update 'params:query' block to match URL",
            ]);
        });
    });

    describe("path params", () => {
        it("removes the description when replacing a path key", () => {
            const url = "https://example.com/:other";
            const content = getRequestFile(
                url,
                "params:path {\n  @description('some text')\n  id: 1\n}",
            );
            const actions = getActions(
                content,
                NonBlockSpecificDiagnosticCode.PathParamsBlockMissingValuesFromUrl,
            );

            expect(applyAction(content, actions[0])).toEqual(
                getRequestFile(url, "params:path {\n  other: \n}"),
            );
        });

        it("adds missing entries to the path params block", () => {
            const content = getRequestFile(
                "https://example.com/:a/:b",
                "params:path {\n  a: 1\n}",
            );

            const actions = getActions(
                content,
                NonBlockSpecificDiagnosticCode.PathParamsBlockMissingValuesFromUrl,
            );

            expect(actions.map(({ title }) => title)).toEqual([
                "Update 'params:path' block to match URL",
            ]);
            expect(applyAction(content, actions[0])).toEqual(
                getRequestFile(
                    "https://example.com/:a/:b",
                    "params:path {\n  a: 1\n  b: \n}",
                ),
            );
        });

        it("adds a missing path params block", () => {
            const content = getRequestFile("https://example.com/:a");

            const [action] = getActions(
                content,
                NonBlockSpecificDiagnosticCode.PathParamsBlockMissing,
            );

            expect(applyAction(content, action)).toEqual(
                getRequestFile(
                    "https://example.com/:a",
                    "params:path {\n  a: \n}",
                ),
            );
        });

        it("removes entries from the path params block that are not part of the URL", () => {
            const content = getRequestFile(
                "https://example.com/:a",
                "params:path {\n  a: 1\n  b: 2\n}",
            );

            const [action] = getActions(
                content,
                NonBlockSpecificDiagnosticCode.UrlFromMethodBlockMissingPathParams,
            );

            expect(applyAction(content, action)).toEqual(
                getRequestFile(
                    "https://example.com/:a",
                    "params:path {\n  a: 1\n}",
                ),
            );
        });

        it("adds and removes entries at once if the URL and the path params block both have entries the other one lacks", () => {
            const content = getRequestFile(
                "https://example.com/:a/:c",
                "params:path {\n  a: 1\n  b: 2\n}",
            );

            const [action] = getActions(
                content,
                NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingPathParamsBlock,
            );

            expect(applyAction(content, action)).toEqual(
                getRequestFile(
                    "https://example.com/:a/:c",
                    "params:path {\n  a: 1\n  c: \n}",
                ),
            );
        });
    });

    it("offers no fixes for other diagnostics", () => {
        const content = getRequestFile(
            "https://example.com?a=1",
            "params:query {\n  b: 1\n}",
        );

        expect(
            getActions(
                content,
                NonBlockSpecificDiagnosticCode.MissingMetaBlock,
            ),
        ).toEqual([]);
    });

    it("offers no fixes for request types that do not support URL params", () => {
        const content = getRequestFile(
            "grpc://example.com?a=1",
            undefined,
            "grpc",
        ).replace("get {", "grpc {");

        expect(
            getActions(
                content,
                NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
            ),
        ).toEqual([]);
    });

    it("offers a fix shared by multiple diagnostics only once", () => {
        const content = getRequestFile(
            "https://example.com/:a/:c",
            "params:path {\n  a: 1\n  b: 2\n}",
        );
        const diagnostics = [
            getDiagnostic(
                NonBlockSpecificDiagnosticCode.UrlFromMethodBlockMissingPathParams,
            ),
            getDiagnostic(
                NonBlockSpecificDiagnosticCode.PathParamsBlockMissingValuesFromUrl,
            ),
        ];

        const actions = handleCodeActionRequest({
            uri,
            fileContent: content,
            diagnostics,
        });

        expect(actions).toHaveLength(1);
        expect(actions[0].diagnostics).toEqual(diagnostics);
    });

    it("links each fix to the diagnostic it belongs to", () => {
        const content = getRequestFile("https://example.com?a=1");
        const diagnostic = getDiagnostic(
            NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
        );

        const [action] = handleCodeActionRequest({
            uri,
            fileContent: content,
            diagnostics: [diagnostic],
        });

        expect(action.diagnostics).toEqual([diagnostic]);
    });
});

describe("handleCodeActionRequest for assertions", () => {
    it("replaces a misspelled operator and keeps the operand", () => {
        const content = getAssertFile(["res.body: notcontains secret"]);

        const actions = getAssertionActions(content);

        expect(actions.map(({ title }) => title)).toEqual([
            "Replace with operator 'notContains'",
        ]);
        expect(applyAction(content, actions[0])).toEqual(
            getAssertFile(["res.body: notContains secret"]),
        );
    });

    it("adds the operator 'eq' to a value without operator", () => {
        const content = getAssertFile(["res.status: 200"]);

        const actions = getAssertionActions(content);

        expect(actions.map(({ title }) => title)).toEqual([
            "Add the operator 'eq'",
        ]);
        expect(applyAction(content, actions[0])).toEqual(
            getAssertFile(["res.status: eq 200"]),
        );
    });

    it("offers a separate fix for each assertion, even if the fixes have the same title", () => {
        const content = getAssertFile(["res.status: 200", "res.body.id: 5"]);

        const actions = getAssertionActions(content);

        expect(actions).toHaveLength(2);
        expect(
            TextDocument.applyEdits(
                TextDocument.create(uri, "bru", 1, content),
                actions.flatMap(({ edit }) => edit?.changes?.[uri] ?? []),
            ),
        ).toEqual(getAssertFile(["res.status: eq 200", "res.body.id: eq 5"]));
    });

    it("offers no fix for valid assertions", () => {
        expect(
            getAssertionActions(getAssertFile(["res.status: eq 200"])),
        ).toEqual([]);
    });

    it("also offers the fixes for request types without URL params", () => {
        const content = getAssertFile(["res.status: 200"], "grpc");

        expect(getAssertionActions(content)).toHaveLength(1);
    });
});

function getAssertFile(assertionLines: string[], type = "http") {
    return [
        `meta {\n  name: request\n  type: ${type}\n  seq: 1\n}`,
        `get {\n  url: https://example.com\n}`,
        `assert {\n  ${assertionLines.join("\n  ")}\n}`,
    ]
        .join("\n\n")
        .concat("\n");
}

/** Uses the real diagnostics, so that the data that the fixes need is the one that the diagnostics provide. */
function getAssertionActions(content: string) {
    const diagnostics = determineDiagnosticsForRequestFile(
        "/collection/request.bru",
        content,
        createItemProviderStub<TypedCollectionItemProvider>(
            "/collection",
            CollectionFormat.Bru,
        ),
        new RelatedFilesDiagnosticsHelper(),
    ).filter(({ code }) =>
        (
            Object.values(RelevantWithinAssertBlockDiagnosticCode) as string[]
        ).includes(code),
    );

    return handleCodeActionRequest({ uri, fileContent: content, diagnostics });
}

function getRequestFile(url: string, additionalBlock?: string, type = "http") {
    return [
        `meta {\n  name: request\n  type: ${type}\n  seq: 1\n}`,
        `get {\n  url: ${url}\n  body: none\n  auth: none\n}`,
        ...(additionalBlock ? [additionalBlock] : []),
    ]
        .join("\n\n")
        .concat("\n");
}

function getDiagnostic(code: string): Diagnostic {
    return {
        message: "",
        code,
        range: {
            start: { line: 0, character: 0 },
            end: { line: 0, character: 0 },
        },
    };
}

function getActions(content: string, diagnosticCode: string) {
    return handleCodeActionRequest({
        uri,
        fileContent: content,
        diagnostics: [getDiagnostic(diagnosticCode)],
    });
}

function applyAction(
    content: string,
    action: ReturnType<typeof handleCodeActionRequest>[number],
) {
    return TextDocument.applyEdits(
        TextDocument.create(uri, "bru", 1, content),
        action.edit?.changes?.[uri] ?? [],
    );
}
