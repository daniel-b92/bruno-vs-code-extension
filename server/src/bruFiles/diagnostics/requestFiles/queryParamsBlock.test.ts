import { describe, expect, it } from "@jest/globals";
import { CollectionFormat } from "@global_shared";
import { createItemProviderStub } from "@global_shared/_testingUtils";
import { TypedCollectionItemProvider } from "../../../shared";
import { NonBlockSpecificDiagnosticCode } from "../shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { RelatedFilesDiagnosticsHelper } from "../shared/helpers/relatedFilesDiagnosticsHelper";
import { determineDiagnosticsForRequestFile } from "./determineDiagnosticsForRequestFile";

describe("diagnostics for query params blocks in request files", () => {
    it("does not warn about a missing block if the block contains an invalid line", () => {
        const codes = getDiagnosticCodes(
            "https://example.com?key=abc",
            "params:query {\n  some text\n  key: abc\n}",
        );

        // Only the invalid line is reported.
        expect(codes).toContain(
            NonBlockSpecificDiagnosticCode.DictionaryBlocksNotStructuredCorrectly,
        );
        expect(codes).not.toContain(
            NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
        );
        expect(codes).not.toContain(
            NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
        );
    });

    it("does not warn about a missing block if the block is empty", () => {
        const codes = getDiagnosticCodes(
            "https://example.com?key=abc",
            "params:query {\n}",
        );

        // Only the empty block is reported, as for `params:path`.
        expect(codes).toContain(
            NonBlockSpecificDiagnosticCode.DictionaryBlocksWithoutContent,
        );
        expect(codes).not.toContain(
            NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
        );
    });

    it("warns about a missing block if there is no query params block", () => {
        const codes = getDiagnosticCodes("https://example.com?key=abc");

        expect(codes).toContain(
            NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
        );
    });

    it("does not warn if the block matches the URL", () => {
        const codes = getDiagnosticCodes(
            "https://example.com?key=abc",
            "params:query {\n  key: abc\n}",
        );

        expect(codes).not.toContain(
            NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
        );
        expect(codes).not.toContain(
            NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
        );
    });

    it("does not warn if a quoted query param name in the block matches the URL", () => {
        const codes = getDiagnosticCodes(
            "https://example.com?filter:name=x",
            'params:query {\n  "filter:name": x\n  ~"a b": 1\n}',
        );

        expect(codes).not.toContain(
            NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
        );
        expect(codes).not.toContain(
            NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
        );
    });

    it("does not warn if the block matches the URL apart from its fragment", () => {
        const codes = getDiagnosticCodes(
            "https://example.com?key=abc#top",
            "params:query {\n  key: abc\n}",
        );

        expect(codes).not.toContain(
            NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
        );
        expect(codes).not.toContain(
            NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
        );
    });

    it("does not warn about a missing block for query params behind the fragment", () => {
        const codes = getDiagnosticCodes("https://example.com#top?key=abc");

        expect(codes).not.toContain(
            NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
        );
        expect(codes).not.toContain(
            NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
        );
    });

    it("warns about a missing block without reading the fragment as part of a value", () => {
        const diagnostics = getDiagnostics("https://example.com?key=abc#top");
        const missingBlock = diagnostics.find(
            ({ code }) =>
                code === NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
        );

        expect(missingBlock).toBeDefined();
        expect(missingBlock?.message).toContain("key: abc");
        expect(missingBlock?.message).not.toContain("key: abc#top");
    });

    it("still reports a mismatch if the value of an entry contains a '#'", () => {
        const codes = getDiagnosticCodes(
            "https://example.com?a=b#c",
            "params:query {\n  a: b#c\n}",
        );

        expect(codes).toContain(
            NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
        );
    });

    it("reports a mismatch on an annotated query parameter", () => {
        expect(
            getDiagnosticCodes(
                "https://example.com?key=abc",
                "params:query {\n  @description('some text')\n  key: xyz\n}",
            ),
        ).toContain(
            NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
        );
    });

    it("lists names that need quotes in quotes in the message for a missing block", () => {
        const diagnostics = getDiagnostics(
            "https://example.com?filter:name=x&a b=1",
        );
        const missingBlockDiagnostic = diagnostics.find(
            ({ code }) =>
                code == NonBlockSpecificDiagnosticCode.QueryParamsBlockMissing,
        );

        expect(missingBlockDiagnostic?.message).toContain(
            String.raw`"\"filter:name\": x"`,
        );
        expect(missingBlockDiagnostic?.message).toContain(
            String.raw`"\"a b\": 1"`,
        );
    });

    it("still reports a mismatch between the URL and a valid block", () => {
        const codes = getDiagnosticCodes(
            "https://example.com?key=abc",
            "params:query {\n  key: xyz\n}",
        );

        expect(codes).toContain(
            NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingQueryParamsBlock,
        );
    });
});

function getDiagnosticCodes(url: string, additionalBlock?: string) {
    return getDiagnostics(url, additionalBlock).map(({ code }) => code);
}

function getDiagnostics(url: string, additionalBlock?: string) {
    const content = [
        "meta {\n  name: request\n  type: http\n  seq: 1\n}",
        `get {\n  url: ${url}\n  body: none\n  auth: none\n}`,
        ...(additionalBlock ? [additionalBlock] : []),
    ]
        .join("\n\n")
        .concat("\n");

    return determineDiagnosticsForRequestFile(
        "/collection/request.bru",
        content,
        createItemProviderStub<TypedCollectionItemProvider>(
            "/collection",
            CollectionFormat.Bru,
        ),
        new RelatedFilesDiagnosticsHelper(),
    );
}
