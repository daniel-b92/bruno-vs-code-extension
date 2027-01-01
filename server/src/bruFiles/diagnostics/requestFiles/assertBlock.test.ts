import { describe, expect, it } from "@jest/globals";
import { AssertionOperator, CollectionFormat } from "@global_shared";
import { createItemProviderStub } from "@global_shared/_testingUtils";
import { DiagnosticSeverity } from "vscode-languageserver";
import { TypedCollectionItemProvider } from "../../../shared";
import { NonBlockSpecificDiagnosticCode } from "../shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { RelevantWithinAssertBlockDiagnosticCode } from "../shared/diagnosticCodes/relevantWithinAssertBlockDiagnosticCodeEnum";
import { RelatedFilesDiagnosticsHelper } from "../shared/helpers/relatedFilesDiagnosticsHelper";
import { determineDiagnosticsForRequestFile } from "./determineDiagnosticsForRequestFile";

describe("diagnostics for assert blocks in request files", () => {
    it("does not report valid assertions", () => {
        const diagnostics = getAssertDiagnostics([
            "res.status: eq 200",
            "res.body: isJson",
            "res.body.name: matches ^a.*z$",
            "res.body.ids: in [1, 2]",
            "res.body.token: eq {{expectedToken}}",
            "res.body.notes: notContains secret",
        ]);

        expect(diagnostics).toEqual([]);
    });

    describe("value without a known operator", () => {
        it("only hints that Bruno uses 'eq' for a plain value", () => {
            const diagnostics = getAssertDiagnostics([
                "res.status: 200",
                "res.body.id: {{id}}",
                "res.body.state: active",
                "res.body.value: null",
                "res.body.country: IN",
            ]);

            expect(diagnostics.map(({ code }) => code)).toEqual(
                Array(5).fill(
                    RelevantWithinAssertBlockDiagnosticCode.ValueWithoutOperator,
                ),
            );
            expect(
                diagnostics.every(
                    ({ severity }) => severity == DiagnosticSeverity.Hint,
                ),
            ).toBe(true);
            expect(diagnostics[0].message).toContain("'eq 200'");
        });

        it("covers the whole value for the hint", () => {
            const [{ range }] = getAssertDiagnostics(["res.status: not equal"]);

            expect(range.start).toEqual({ line: 11, character: 14 });
            expect(range.end).toEqual({ line: 11, character: 23 });
        });

        it("warns about a first word that looks like a misspelled operator", () => {
            const diagnostics = getAssertDiagnostics([
                "res.body: notcontains a",
            ]);

            expect(diagnostics).toHaveLength(1);
            expect(diagnostics[0].code).toBe(
                RelevantWithinAssertBlockDiagnosticCode.MisspelledOperator,
            );
            expect(diagnostics[0].severity).toBe(DiagnosticSeverity.Warning);
            expect(diagnostics[0].message).toContain("'notContains'");
            expect(diagnostics[0].data).toEqual({
                suggestedOperator: AssertionOperator.NotContains,
            });
            // Only the first word is highlighted.
            expect(diagnostics[0].range.start.character).toBe(12);
            expect(diagnostics[0].range.end.character).toBe(23);
        });

        it.each([
            ["EQ 200", AssertionOperator.Equals],
            ["isjson", AssertionOperator.IsJson],
            ["startWith /api", AssertionOperator.StartsWith],
        ])("suggests an operator for '%s'", (value, operator) => {
            const diagnostics = getAssertDiagnostics([`res.body: ${value}`]);

            expect(diagnostics).toHaveLength(1);
            expect(diagnostics[0].code).toBe(
                RelevantWithinAssertBlockDiagnosticCode.MisspelledOperator,
            );
            expect(diagnostics[0].data).toEqual({
                suggestedOperator: operator,
            });
        });

        it("does not report an empty value", () => {
            expect(getAssertDiagnostics(["res.status:"])).toEqual([]);
        });
    });

    describe("operands", () => {
        it("warns about a value for an operator that doesn't need one", () => {
            const diagnostics = getAssertDiagnostics(["res.body: isJson foo"]);

            expect(diagnostics).toHaveLength(1);
            expect(diagnostics[0].code).toBe(
                RelevantWithinAssertBlockDiagnosticCode.OperandForUnaryOperator,
            );
            expect(diagnostics[0].severity).toBe(DiagnosticSeverity.Warning);
            // Only the ignored value is highlighted.
            expect(diagnostics[0].range.start.character).toBe(19);
            expect(diagnostics[0].range.end.character).toBe(22);
        });

        it("warns about a missing value for an operator that needs one", () => {
            const diagnostics = getAssertDiagnostics(["res.status: eq"]);

            expect(diagnostics).toHaveLength(1);
            expect(diagnostics[0].code).toBe(
                RelevantWithinAssertBlockDiagnosticCode.MissingOperandForBinaryOperator,
            );
            expect(diagnostics[0].severity).toBe(DiagnosticSeverity.Warning);
        });
    });

    it("ignores disabled assertions", () => {
        expect(
            getAssertDiagnostics([
                "~res.status: 200",
                "~res.body: isJson foo",
                "~res.status: eq",
            ]),
        ).toEqual([]);
    });

    describe("multiline values", () => {
        it("accepts them without checking the operator", () => {
            expect(
                getAssertDiagnostics([
                    "res.body: '''",
                    "  eq a",
                    "  b",
                    "'''",
                    "res.status: eq 200",
                ]),
            ).toEqual([]);
        });

        it("still checks the assertions in the lines after them", () => {
            const diagnostics = getAssertDiagnostics([
                "res.body: '''",
                "  eq a",
                "'''",
                "res.status: eq",
            ]);

            expect(diagnostics).toHaveLength(1);
            expect(diagnostics[0].code).toBe(
                RelevantWithinAssertBlockDiagnosticCode.MissingOperandForBinaryOperator,
            );
            expect(diagnostics[0].range.start.line).toBe(14);
        });

        it("reports missing closing quotes", () => {
            expect(
                getAssertDiagnostics(["res.body: '''", "  eq a"]).map(
                    ({ code }) => code,
                ),
            ).toEqual([
                NonBlockSpecificDiagnosticCode.InvalidSMultilineStringInDictionaryBlock,
            ]);
        });
    });

    describe("duplicates", () => {
        it("allows to assert the same expression multiple times", () => {
            const diagnostics = getAssertDiagnostics([
                "res.body.id: isDefined",
                "res.body.id: isNumber",
                "res.body.id: gt 0",
            ]);

            expect(diagnostics).toEqual([]);
        });

        it("reports identical assertions", () => {
            const diagnostics = getAssertDiagnostics([
                "res.body.id: isNumber",
                "res.body.id: gt 0",
                "res.body.id:   isNumber",
            ]);

            expect(diagnostics).toHaveLength(1);
            expect(diagnostics[0].code).toBe(
                NonBlockSpecificDiagnosticCode.MultipleDefinitionsForSameKeyInDictionaryBlock,
            );
            expect(diagnostics[0].range.start.line).toBe(13);
            expect(
                diagnostics[0].relatedInformation?.map(
                    ({ location }) => location.range.start.line,
                ),
            ).toEqual([11]);
        });

        it("ignores disabled duplicates", () => {
            expect(
                getAssertDiagnostics([
                    "res.status: eq 200",
                    "~res.status: eq 200",
                ]),
            ).toEqual([]);
        });
    });
});

/** Only returns the diagnostics that are about the assertions (and not e.g. about missing blocks in the minimal file). */
function getAssertDiagnostics(assertionLines: string[]) {
    const content = `meta {
  name: request
  type: http
  seq: 1
}

get {
  url: https://example.com
}

assert {
  ${assertionLines.join("\n  ")}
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
    ).filter(({ range: { start } }) => start.line >= 11);
}
