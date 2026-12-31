import { describe, expect, it } from "@jest/globals";
import { CollectionFormat } from "@global_shared";
import { createItemProviderStub } from "@global_shared/_testingUtils";
import { join, resolve } from "path";
import { URI } from "vscode-uri";
import { TypedCollectionItemProvider } from "../../../shared";
import { NonBlockSpecificDiagnosticCode } from "../shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { RelatedFilesDiagnosticsHelper } from "../shared/helpers/relatedFilesDiagnosticsHelper";
import { determineDiagnosticsForRequestFile } from "./determineDiagnosticsForRequestFile";

describe("relatedInformation URIs in request file diagnostics", () => {
    const collectionRoot = resolve("collection");
    const filePath = join(collectionRoot, "folder#1", "request.bru");
    const expectedUri = URI.file(filePath).toString();

    it("encodes '#' in the expected file URI", () => {
        expect(expectedUri).toContain("folder%231");
        expect(expectedUri).not.toContain("#");
    });

    it("uses a file URI for duplicate blocks", () => {
        const content = [
            "meta {\n  name: request\n  type: http\n  seq: 1\n}",
            "get {\n  url: https://example.com\n  body: none\n  auth: none\n}",
            "headers {\n  a: b\n}",
            "headers {\n  c: d\n}",
        ]
            .join("\n\n")
            .concat("\n");

        const uris = getRelatedInformationUris(
            filePath,
            collectionRoot,
            content,
            NonBlockSpecificDiagnosticCode.MultipleDefinitionsForSameBlocks,
        );

        expect(uris).toHaveLength(2);
        expect(uris).toEqual([expectedUri, expectedUri]);
    });

    it("uses a file URI for multiple text ranges outside of blocks", () => {
        const content = [
            "stray text one",
            "meta {\n  name: request\n  type: http\n  seq: 1\n}",
            "get {\n  url: https://example.com\n  body: none\n  auth: none\n}",
            "stray text two",
        ]
            .join("\n\n")
            .concat("\n");

        const uris = getRelatedInformationUris(
            filePath,
            collectionRoot,
            content,
            NonBlockSpecificDiagnosticCode.TextOutsideOfBlocks,
        );

        expect(uris).toHaveLength(2);
        expect(uris).toEqual([expectedUri, expectedUri]);
    });

    it("uses a file URI for multiple malformed dictionary array fields", () => {
        const content = [
            "meta {\n  name: request\n  type: http\n  seq: 1\n  tags: foo\n  tags: bar\n}",
            "get {\n  url: https://example.com\n  body: none\n  auth: none\n}",
        ]
            .join("\n\n")
            .concat("\n");

        const uris = getRelatedInformationUris(
            filePath,
            collectionRoot,
            content,
            NonBlockSpecificDiagnosticCode.ArrayFieldsInDictionaryBlocksNotStructuredCorrectly,
        );

        expect(uris).toHaveLength(2);
        expect(uris).toEqual([expectedUri, expectedUri]);
    });

    it("uses a file URI for multiple invalid dictionary array field values", () => {
        const content = [
            "meta {\n  name: request\n  type: http\n  seq: 1\n  tags: [\n    a@b\n    c$d\n  ]\n}",
            "get {\n  url: https://example.com\n  body: none\n  auth: none\n}",
        ]
            .join("\n\n")
            .concat("\n");

        const uris = getRelatedInformationUris(
            filePath,
            collectionRoot,
            content,
            NonBlockSpecificDiagnosticCode.InvalidValuesForArrayFieldsInDictionaryBlocks,
        );

        expect(uris).toHaveLength(2);
        expect(uris).toEqual([expectedUri, expectedUri]);
    });
});

function getRelatedInformationUris(
    filePath: string,
    collectionRoot: string,
    content: string,
    code: NonBlockSpecificDiagnosticCode,
): string[] {
    const diagnostic = determineDiagnosticsForRequestFile(
        filePath,
        content,
        createItemProviderStub<TypedCollectionItemProvider>(
            collectionRoot,
            CollectionFormat.Bru,
        ),
        new RelatedFilesDiagnosticsHelper(),
    ).find((entry) => entry.code === code);

    expect(diagnostic?.relatedInformation).toBeDefined();
    return diagnostic!.relatedInformation!.map(({ location: { uri } }) => uri);
}
