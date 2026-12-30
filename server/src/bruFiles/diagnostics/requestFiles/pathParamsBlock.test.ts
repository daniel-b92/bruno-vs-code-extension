import { describe, expect, it } from "@jest/globals";
import { CollectionFormat } from "@global_shared";
import { createItemProviderStub } from "@global_shared/_testingUtils";
import { TypedCollectionItemProvider } from "../../../shared";
import { NonBlockSpecificDiagnosticCode } from "../shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { RelatedFilesDiagnosticsHelper } from "../shared/helpers/relatedFilesDiagnosticsHelper";
import { determineDiagnosticsForRequestFile } from "./determineDiagnosticsForRequestFile";

describe("diagnostics for path params blocks in request files", () => {
    it("lists the full keys of a missing block, including one-character keys", () => {
        const diagnostics = getDiagnostics("https://example.com/:abc/:id/:x");

        const missingBlockDiagnostic = diagnostics.find(
            ({ code }) =>
                code == NonBlockSpecificDiagnosticCode.PathParamsBlockMissing,
        );

        expect(missingBlockDiagnostic?.message).toContain(
            JSON.stringify(["abc", "id", "x"], null, 2),
        );
    });

    it("does not report a missing block if the block matches the URL", () => {
        const codes = getDiagnostics(
            "https://example.com/:abc/:id",
            "params:path {\n  abc: 1\n  id: 2\n}",
        ).map(({ code }) => code);

        expect(codes).not.toContain(
            NonBlockSpecificDiagnosticCode.PathParamsBlockMissing,
        );
        expect(codes).not.toContain(
            NonBlockSpecificDiagnosticCode.UrlFromMethodBlockNotMatchingPathParamsBlock,
        );
    });
});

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
