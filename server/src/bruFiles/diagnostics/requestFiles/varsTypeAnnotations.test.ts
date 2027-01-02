import { describe, expect, it } from "@jest/globals";
import { CollectionFormat } from "@global_shared";
import { createItemProviderStub } from "@global_shared/_testingUtils";
import { DiagnosticSeverity } from "vscode-languageserver";
import { TypedCollectionItemProvider } from "../../../shared";
import { NonBlockSpecificDiagnosticCode } from "../shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { RelatedFilesDiagnosticsHelper } from "../shared/helpers/relatedFilesDiagnosticsHelper";
import { determineDiagnosticsForRequestFile } from "./determineDiagnosticsForRequestFile";

describe.each(["vars:pre-request", "vars:post-response"])(
    "type annotation diagnostics in %s",
    (blockName) => {
        it.each([
            ["object", '{\n"a": 1\n}'],
            ["number", "12"],
            ["boolean", "true"],
            ["boolean", "false"],
        ])("accepts a multiline @%s value: %s", (type, value) => {
            expect(
                getDiagnostics(blockName, type, multilineValue(value)),
            ).toEqual([]);
        });

        it.each([
            ["object", "abc"],
            ["object", "12"],
            ["object", "true"],
            ["number", "abc"],
            ["boolean", "yes"],
        ])("reports an invalid multiline @%s value: %s", (type, value) => {
            const diagnostics = getDiagnostics(
                blockName,
                type,
                multilineValue(value),
            );

            expect(diagnostics).toHaveLength(1);
            expect(diagnostics[0]).toMatchObject({
                code: NonBlockSpecificDiagnosticCode.TypeAnnotationNotMatchingValueInDictionaryBlock,
                message: `Is not a valid ${type}`,
                severity: DiagnosticSeverity.Warning,
            });
        });

        it.each(["object", "number", "boolean"])(
            "only reports the missing closing quotes for an unfinished @%s value",
            (type) => {
                const diagnostics = getDiagnostics(
                    blockName,
                    type,
                    "'''\n    abc",
                );

                expect(diagnostics).toHaveLength(1);
                expect(diagnostics[0]).toMatchObject({
                    code: NonBlockSpecificDiagnosticCode.InvalidSMultilineStringInDictionaryBlock,
                    message: "Missing closing quotes ''' for multiline string.",
                });
            },
        );

        it.each([
            ["object", '{"a": 1}', true],
            ["number", "12", true],
            ["boolean", "true", true],
            ["object", "abc", false],
            ["number", "abc", false],
            ["boolean", "yes", false],
        ])("preserves single-line @%s validation: %s", (type, value, valid) => {
            const diagnostics = getDiagnostics(blockName, type, value);

            if (valid) {
                expect(diagnostics).toEqual([]);
            } else {
                expect(diagnostics).toHaveLength(1);
                expect(diagnostics[0].code).toBe(
                    NonBlockSpecificDiagnosticCode.TypeAnnotationNotMatchingValueInDictionaryBlock,
                );
            }
        });
    },
);

function getDiagnostics(blockName: string, type: string, value: string) {
    const documentText = `meta {
  name: request
  type: http
  seq: 1
}

get {
  url: https://example.com
  body: none
  auth: none
}

assert {
  res.status: eq 200
}

${blockName} {
  @${type}
  value: ${value}
}`;

    return determineDiagnosticsForRequestFile(
        "/collection/request.bru",
        documentText,
        createItemProviderStub<TypedCollectionItemProvider>(
            "/collection",
            CollectionFormat.Bru,
        ),
        new RelatedFilesDiagnosticsHelper(),
    );
}

function multilineValue(value: string) {
    return `'''\n    ${value.replaceAll("\n", "\n    ")}\n  '''`;
}
