import { describe, it, expect } from "@jest/globals";
import { CollectionFormat } from "@global_shared";
import { createItemProviderStub } from "@global_shared/_testingUtils";
import { TypedCollectionItemProvider } from "../../../shared";
import { NonBlockSpecificDiagnosticCode } from "../shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { RelevantWithinMetaBlockDiagnosticCode } from "../shared/diagnosticCodes/relevantWithinMetaBlockDiagnosticCodeEnum";
import { RelatedFilesDiagnosticsHelper } from "../shared/helpers/relatedFilesDiagnosticsHelper";
import { determineDiagnosticsForFolderSettingsFile } from "./determineDiagnosticsForFolderSettingsFile";

describe("determineDiagnosticsForFolderSettingsFile", () => {
    describe("tags in the meta block", () => {
        it("does not report valid tags", () => {
            expect(
                getDiagnostics(["tags: [", "    a", "    b", "  ]"]),
            ).toEqual([]);
        });

        it("reports duplicate tags", () => {
            const diagnostics = getDiagnostics([
                "tags: [",
                "    a",
                "    a",
                "  ]",
            ]);

            expect(diagnostics).toHaveLength(1);
            expect(diagnostics[0].code).toBe(
                RelevantWithinMetaBlockDiagnosticCode.DuplicateTagsDefined,
            );
        });

        it("reports tags that are not defined as an array", () => {
            const diagnostics = getDiagnostics(["tags: a"]);

            expect(diagnostics).toHaveLength(1);
            expect(diagnostics[0].code).toBe(
                NonBlockSpecificDiagnosticCode.ArrayFieldsInDictionaryBlocksNotStructuredCorrectly,
            );
        });
    });

    describe("keys in the meta block", () => {
        it("reports a missing sequence", () => {
            const diagnostics = getDiagnostics([], ["name: folder"]);

            expect(diagnostics).toHaveLength(1);
            expect(diagnostics[0].code).toBe(
                RelevantWithinMetaBlockDiagnosticCode.KeysMissingInMetaBlock,
            );
        });

        it("reports unknown keys", () => {
            const diagnostics = getDiagnostics(["unknown: a"]);

            expect(diagnostics).toHaveLength(1);
            expect(diagnostics[0].code).toBe(
                RelevantWithinMetaBlockDiagnosticCode.UnknownKeysDefinedInMetaBlock,
            );
        });

        it("reports a missing name value", () => {
            const diagnostics = getDiagnostics([], ["name:", "seq: 1"]);

            expect(diagnostics).toHaveLength(1);
            expect(diagnostics[0].code).toBe(
                RelevantWithinMetaBlockDiagnosticCode.MandatoryValuesMissingInMetaBlock,
            );
        });

        it("reports duplicate keys", () => {
            const diagnostics = getDiagnostics(["seq: 2"]);

            expect(diagnostics).toHaveLength(1);
            expect(diagnostics[0].code).toBe(
                RelevantWithinMetaBlockDiagnosticCode.DuplicateKeysDefinedInMetaBlock,
            );
        });
    });

    describe("multiline values in the headers block", () => {
        it("does not report valid multiline values", () => {
            expect(
                getDiagnostics([], undefined, [
                    "X-Example: '''",
                    "  a",
                    "  b",
                    "'''",
                    "first: 1",
                ]),
            ).toEqual([]);
        });

        it("reports missing closing quotes", () => {
            expect(
                getDiagnostics([], undefined, ["X-Example: '''", "  a"]).map(
                    ({ code }) => code,
                ),
            ).toEqual([
                NonBlockSpecificDiagnosticCode.InvalidSMultilineStringInDictionaryBlock,
            ]);
        });
    });
});

function getDiagnostics(
    additionalMetaLines: string[],
    metaLines = ["name: folder", "seq: 1"],
    headerLines: string[] = [],
) {
    const content = `meta {
  ${metaLines.concat(additionalMetaLines).join("\n  ")}
}
${
    headerLines.length > 0
        ? `
headers {
  ${headerLines.join("\n  ")}
}
`
        : ""
}`;

    return determineDiagnosticsForFolderSettingsFile(
        "/collection/folder/folder.bru",
        content,
        createItemProviderStub<TypedCollectionItemProvider>(
            "/collection",
            CollectionFormat.Bru,
        ),
        new RelatedFilesDiagnosticsHelper(),
    );
}
