import { describe, expect, it } from "@jest/globals";
import { CollectionFormat } from "@global_shared";
import { createItemProviderStub } from "@global_shared/_testingUtils";
import { TypedCollectionItemProvider } from "../../../shared";
import { NonBlockSpecificDiagnosticCode } from "../shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { RelatedFilesDiagnosticsHelper } from "../shared/helpers/relatedFilesDiagnosticsHelper";
import { determineDiagnosticsForRequestFile } from "./determineDiagnosticsForRequestFile";

describe("diagnostics for path params blocks in request files", () => {
    it("reports complete parameter names when the block is missing", () => {
        const content = "meta {\n  name: request\n  type: http\n  seq: 1\n}\n\nget {\n  url: https://example.com/:abc/:id\n  body: none\n  auth: none\n}\n";
        const diagnostics = determineDiagnosticsForRequestFile(
            "/collection/request.bru",
            content,
            createItemProviderStub<TypedCollectionItemProvider>("/collection", CollectionFormat.Bru),
            new RelatedFilesDiagnosticsHelper(),
        );
        const missing = diagnostics.find(
            ({ code }) => code === NonBlockSpecificDiagnosticCode.PathParamsBlockMissing,
        );
        expect(missing).toBeDefined();
        expect(missing?.message).toContain('"abc"');
        expect(missing?.message).toContain('"id"');
    });
});