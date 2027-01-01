import { describe, expect, it } from "@jest/globals";
import { CollectionFormat } from "@global_shared";
import { createItemProviderStub } from "@global_shared/_testingUtils";
import { TypedCollectionItemProvider } from "../../../shared";
import { NonBlockSpecificDiagnosticCode } from "../shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { RelatedFilesDiagnosticsHelper } from "../shared/helpers/relatedFilesDiagnosticsHelper";
import { determineDiagnosticsForRequestFile } from "./determineDiagnosticsForRequestFile";

describe("diagnostics for path params blocks in request files", () => {
    it("lists complete keys when the path params block is missing", () => {
        const content = [
            "meta {\n  name: request\n  type: http\n  seq: 1\n}",
            "get {\n  url: https://example.com/:abc/:id/:x\n  body: none\n  auth: none\n}",
        ]
            .join("\n\n")
            .concat("\n");

        const diagnostics = determineDiagnosticsForRequestFile(
            "/collection/request.bru",
            content,
            createItemProviderStub<TypedCollectionItemProvider>(
                "/collection",
                CollectionFormat.Bru,
            ),
            new RelatedFilesDiagnosticsHelper(),
        );

        const diagnostic = diagnostics.find(
            ({ code }) =>
                code === NonBlockSpecificDiagnosticCode.PathParamsBlockMissing,
        );

        expect(diagnostic?.message).toBe(
            `Missing a 'params:path' block with the following keys: [\n  "abc",\n  "id",\n  "x"\n].`,
        );
    });
});
