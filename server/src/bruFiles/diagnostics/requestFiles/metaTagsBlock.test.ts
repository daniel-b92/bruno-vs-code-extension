import { describe, expect, it } from "@jest/globals";
import { CollectionFormat } from "@global_shared";
import { createItemProviderStub } from "@global_shared/_testingUtils";
import { TypedCollectionItemProvider } from "../../../shared";
import { NonBlockSpecificDiagnosticCode } from "../shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { RelevantWithinMetaBlockDiagnosticCode } from "../shared/diagnosticCodes/relevantWithinMetaBlockDiagnosticCodeEnum";
import { RelatedFilesDiagnosticsHelper } from "../shared/helpers/relatedFilesDiagnosticsHelper";
import { determineDiagnosticsForRequestFile } from "./determineDiagnosticsForRequestFile";

describe("diagnostics for tags in meta blocks of request files", () => {
    it("reports the exact count, last range, and previous locations when a tag is defined three times", () => {
        const diagnostics = getDiagnostics(
            "meta {\n  name: request\n  type: http\n  seq: 1\n  tags: [\n    a\n    b\n    b\n    b\n  ]\n}",
        );

        const dup = diagnostics.filter(
            (d) =>
                d.code ===
                RelevantWithinMetaBlockDiagnosticCode.DuplicateTagsDefined,
        );
        expect(dup).toHaveLength(1);
        expect(dup[0].message).toBe("Value 'b' is defined 3 times");
        expect(dup[0].range.start.line).toBe(8);
        expect(
            dup[0].relatedInformation?.map((r) => r.location.range.start.line),
        ).toEqual([6, 7]);
    });

    it("reports each duplicate tag separately when multiple tags are defined several times", () => {
        const diagnostics = getDiagnostics(
            "meta {\n  name: request\n  type: http\n  seq: 1\n  tags: [\n    a\n    b\n    b\n    a\n    a\n  ]\n}",
        );

        const dup = diagnostics.filter(
            (d) =>
                d.code ===
                RelevantWithinMetaBlockDiagnosticCode.DuplicateTagsDefined,
        );
        expect(dup).toHaveLength(2);

        const dupB = dup.find((d) => String(d.message).includes("'b'"));
        expect(dupB?.message).toBe("Value 'b' is defined 2 times");
        expect(dupB?.range.start.line).toBe(7);
        expect(
            dupB?.relatedInformation?.map((r) => r.location.range.start.line),
        ).toEqual([6]);

        const dupA = dup.find((d) => String(d.message).includes("'a'"));
        expect(dupA?.message).toBe("Value 'a' is defined 3 times");
        expect(dupA?.range.start.line).toBe(9);
        expect(
            dupA?.relatedInformation?.map((r) => r.location.range.start.line),
        ).toEqual([5, 8]);
    });

    it("ends the invalid tags structure example with a single closing brace", () => {
        const diagnostics = getDiagnostics(
            "meta {\n  name: request\n  type: http\n  seq: 1\n  tags: foo\n}",
        );

        const structureErr = diagnostics.find(
            (d) =>
                d.code ===
                NonBlockSpecificDiagnosticCode.ArrayFieldsInDictionaryBlocksNotStructuredCorrectly,
        );
        expect(structureErr).toBeDefined();
        expect(String(structureErr?.message).endsWith("\n}")).toBe(true);
        expect(String(structureErr?.message).endsWith("}}")).toBe(false);
    });
});

function getDiagnostics(metaBlock: string) {
    const content = [
        metaBlock,
        "get {\n  url: https://example.com\n  body: none\n  auth: none\n}",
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
