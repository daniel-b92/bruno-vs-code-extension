import { describe, expect, it } from "@jest/globals";
import { CollectionFormat } from "@global_shared";
import { createItemProviderStub } from "@global_shared/_testingUtils";
import { TypedCollectionItemProvider } from "../../../shared";
import { NonBlockSpecificDiagnosticCode } from "../shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { RelatedFilesDiagnosticsHelper } from "../shared/helpers/relatedFilesDiagnosticsHelper";
import { determineDiagnosticsForRequestFile } from "./determineDiagnosticsForRequestFile";

describe("diagnostics for text outside of blocks in request files", () => {
    const metaBlock = "meta {\n  name: request\n  type: http\n  seq: 1\n}";
    const openMethodBlock =
        "get {\n  url: https://example.com\n  body: none\n  auth: none";
    const methodBlock = openMethodBlock + "\n}";

    it("suggests a missing closing bracket after a preceding block", () => {
        expect(
            getTextOutsideOfBlocksMessage(metaBlock + "\n\n" + openMethodBlock),
        ).toBe(
            "Text outside of blocks is not allowed. Are you maybe missing a bracket for closing the block 'get'?",
        );
    });

    it("suggests a missing closing bracket at the start of the file", () => {
        expect(getTextOutsideOfBlocksMessage(openMethodBlock)).toBe(
            "Text outside of blocks is not allowed. Are you maybe missing a bracket for closing the block 'get'?",
        );
    });

    it("suggests a missing closing bracket after a preceding method block with CRLF", () => {
        const content = [
            metaBlock,
            methodBlock,
            "script:pre-request {\n  console.log('hello');",
        ]
            .join("\n\n")
            .replace(/\n/g, "\r\n");

        expect(getTextOutsideOfBlocksMessage(content)).toBe(
            "Text outside of blocks is not allowed. Are you maybe missing a bracket for closing the block 'script:pre-request'?",
        );
    });

    it("does not suggest a missing bracket for text between closed blocks", () => {
        expect(
            getTextOutsideOfBlocksMessage(
                [metaBlock, "foo", methodBlock].join("\n\n"),
            ),
        ).toBe("Text outside of blocks is not allowed.");
    });

    it("does not report text outside of blocks for complete blocks", () => {
        expect(
            getTextOutsideOfBlocksMessage(metaBlock + "\n\n" + methodBlock),
        ).toBeUndefined();
    });
});

function getTextOutsideOfBlocksMessage(content: string) {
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
    )?.message;
}
