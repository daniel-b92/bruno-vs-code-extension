import { describe, expect, it } from "@jest/globals";
import { CollectionFormat } from "@global_shared";
import { createItemProviderStub } from "@global_shared/_testingUtils";
import { TypedCollectionItemProvider } from "../../../shared";
import { NonBlockSpecificDiagnosticCode } from "../shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { RelatedFilesDiagnosticsHelper } from "../shared/helpers/relatedFilesDiagnosticsHelper";
import { determineDiagnosticsForRequestFile } from "./determineDiagnosticsForRequestFile";

const multilineDiagnosticCodes: unknown[] = [
    NonBlockSpecificDiagnosticCode.DictionaryBlocksNotStructuredCorrectly,
    NonBlockSpecificDiagnosticCode.InvalidSMultilineStringInDictionaryBlock,
    NonBlockSpecificDiagnosticCode.InvalidStructureForMultilineValueInDictionaryBlock,
];

describe("multiline values in dictionary blocks of request files", () => {
    describe.each([
        { requestType: "http", blockName: "headers", key: "X-Example" },
        { requestType: "http", blockName: "auth:oauth1", key: "private_key" },
        { requestType: "grpc", blockName: "metadata", key: "example" },
    ])("$blockName", ({ requestType, blockName, key }) => {
        it("does not report valid multiline values", () => {
            expect(
                getMultilineDiagnosticCodes(requestType, blockName, [
                    `${key}: '''`,
                    "  a",
                    "  b",
                    "'''",
                    "first: 1",
                ]),
            ).toEqual([]);
        });

        it("reports missing closing quotes", () => {
            expect(
                getMultilineDiagnosticCodes(requestType, blockName, [
                    `${key}: '''`,
                    "  a",
                ]),
            ).toEqual([
                NonBlockSpecificDiagnosticCode.InvalidSMultilineStringInDictionaryBlock,
            ]);
        });

        it("reports text after the closing quotes", () => {
            expect(
                getMultilineDiagnosticCodes(requestType, blockName, [
                    `${key}: '''`,
                    "  a",
                    "''' b",
                ]),
            ).toEqual([
                NonBlockSpecificDiagnosticCode.InvalidStructureForMultilineValueInDictionaryBlock,
            ]);
        });
    });
});

/** Only returns the codes that are about the structure of the block (and not e.g. about missing keys in the minimal file). */
function getMultilineDiagnosticCodes(
    requestType: string,
    blockName: string,
    blockLines: string[],
) {
    const content = `meta {
  name: request
  type: ${requestType}
  seq: 1
}

${requestType == "grpc" ? "grpc" : "get"} {
  url: https://example.com
}

${blockName} {
  ${blockLines.join("\n  ")}
}
`;

    return determineDiagnosticsForRequestFile(
        "/collection/request.bru",
        content,
        createItemProviderStub<TypedCollectionItemProvider>(
            "/collection",
            CollectionFormat.Bru,
        ),
        new RelatedFilesDiagnosticsHelper(),
    )
        .map(({ code }) => code)
        .filter((code) => multilineDiagnosticCodes.includes(code));
}
