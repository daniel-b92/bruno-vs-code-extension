import { describe, expect, it } from "@jest/globals";
import { CollectionFormat } from "@global_shared";
import { createItemProviderStub } from "@global_shared/_testingUtils";
import { TypedCollectionItemProvider } from "../../../shared";
import { NonBlockSpecificDiagnosticCode } from "../shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { RelatedFilesDiagnosticsHelper } from "../shared/helpers/relatedFilesDiagnosticsHelper";
import { determineDiagnosticsForRequestFile } from "./determineDiagnosticsForRequestFile";

describe("multiline multipart fields", () => {
    it.each(["key", "~key"])("accepts a content type after %s", (key) => {
        expect(
            getDiagnostics(
                "body:multipart-form",
                key,
                "@contentType(application/json)",
            ),
        ).toEqual([]);
    });

    it.each([
        ["body:form-urlencoded", "@contentType(application/json)"],
        ["body:multipart-form", "other text"],
        ["body:multipart-form", "@contentType(application/json) extra"],
        ["body:multipart-form", "@contentType()"],
    ])("reports trailing text in %s: %s", (block, suffix) => {
        expect(getDiagnostics(block, "key", suffix)).toContainEqual(
            expect.objectContaining({
                code: NonBlockSpecificDiagnosticCode.InvalidStructureForMultilineValueInDictionaryBlock,
            }),
        );
    });
});

function getDiagnostics(block: string, key: string, suffix: string) {
    const content = `meta {
  name: request
  type: http
  seq: 1
}

post {
  url: https://example.com
  body: ${block === "body:multipart-form" ? "multipartForm" : "formUrlEncoded"}
  auth: none
}

${block} {
  ${key}: '''
    {"a": 1}
  ''' ${suffix}
  first: 1
}

assert {
  res.status: eq 200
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
    );
}
