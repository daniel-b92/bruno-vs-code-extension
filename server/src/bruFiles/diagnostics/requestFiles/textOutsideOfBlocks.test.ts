import { describe, expect, it } from "@jest/globals";
import { CollectionFormat } from "@global_shared";
import { createItemProviderStub } from "@global_shared/_testingUtils";
import { TypedCollectionItemProvider } from "../../../shared";
import { NonBlockSpecificDiagnosticCode } from "../shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { RelatedFilesDiagnosticsHelper } from "../shared/helpers/relatedFilesDiagnosticsHelper";
import { determineDiagnosticsForRequestFile } from "./determineDiagnosticsForRequestFile";

describe("diagnostics for text outside of blocks in request files", () => {
    it("suggests a missing closing bracket when an unclosed block follows another block", () => {
        const content = [
            "meta {\n  name: request\n  type: http\n  seq: 1\n}",
            "get {\n  url: https://example.com\n  body: none\n  auth: none",
        ].join("\n\n");

        const diagnostic = getTextOutsideOfBlocksDiagnostic(content);

        expect(diagnostic?.message).toBe(
            "Text outside of blocks is not allowed. Are you maybe missing a bracket for closing the block 'get'?",
        );
    });

    it("suggests a missing closing bracket for an unclosed script block after another block", () => {
        const content = [
            "meta {\n  name: request\n  type: http\n  seq: 1\n}",
            "get {\n  url: https://example.com\n  body: none\n  auth: none\n}",
            "script:pre-request {\n  console.log('hi');",
        ].join("\n\n");

        const diagnostic = getTextOutsideOfBlocksDiagnostic(content);

        expect(diagnostic?.message).toBe(
            "Text outside of blocks is not allowed. Are you maybe missing a bracket for closing the block 'script:pre-request'?",
        );
    });

    it("suggests a missing closing bracket when an unclosed block is at the start of the file", () => {
        const content =
            "get {\n  url: https://example.com\n  body: none\n  auth: none";

        const diagnostic = getTextOutsideOfBlocksDiagnostic(content);

        expect(diagnostic?.message).toBe(
            "Text outside of blocks is not allowed. Are you maybe missing a bracket for closing the block 'get'?",
        );
    });

    it("suggests a missing closing bracket for files with CRLF line endings", () => {
        const content = [
            "meta {",
            "  name: request",
            "  type: http",
            "  seq: 1",
            "}",
            "",
            "get {",
            "  url: https://example.com",
            "  body: none",
            "  auth: none",
        ].join("\r\n");

        const diagnostic = getTextOutsideOfBlocksDiagnostic(content);

        expect(diagnostic?.message).toBe(
            "Text outside of blocks is not allowed. Are you maybe missing a bracket for closing the block 'get'?",
        );
    });

    it("does not suggest a missing closing bracket for other text between two blocks", () => {
        const content = [
            "meta {\n  name: request\n  type: http\n  seq: 1\n}",
            "foo",
            "get {\n  url: https://example.com\n  body: none\n  auth: none\n}",
        ]
            .join("\n\n")
            .concat("\n");

        const diagnostic = getTextOutsideOfBlocksDiagnostic(content);

        expect(diagnostic?.message).toBe(
            "Text outside of blocks is not allowed.",
        );
    });

    it("does not suggest a missing closing bracket when unrelated text precedes an unclosed block", () => {
        const content = [
            "meta {\n  name: request\n  type: http\n  seq: 1\n}",
            "foo",
            "get {\n  url: https://example.com\n  body: none\n  auth: none",
        ].join("\n\n");

        const diagnostic = getTextOutsideOfBlocksDiagnostic(content);

        expect(diagnostic?.message).toBe(
            "Text outside of blocks is not allowed.",
        );
    });
});

function getTextOutsideOfBlocksDiagnostic(content: string) {
    return determineDiagnosticsForRequestFile(
        "/collection/request.bru",
        content,
        createItemProviderStub<TypedCollectionItemProvider>(
            "/collection",
            CollectionFormat.Bru,
        ),
        new RelatedFilesDiagnosticsHelper(),
    ).find(
        ({ code }) =>
            code === NonBlockSpecificDiagnosticCode.TextOutsideOfBlocks,
    );
}
