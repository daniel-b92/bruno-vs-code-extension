import { describe, it, expect } from "@jest/globals";
import {
    getExpectedKeyRange,
    getExpectedSameLineValueRange,
    getMissingKeys,
    makeCommonParsingArgs,
    parseTextIntoYamlDocument,
} from "../../../../_testingUtils";
import { YAMLSeq } from "yaml";
import { AssertionMapProperty } from "../../../external/yamlFormat/constants/sharedConstants";
import { AssertionOperator } from "../../../../languageUtils/shared/assertions/assertionConstants";
import { parseAssertionsFromYamlSequence } from "./parseAssertionsFromYamlSequence";

describe("parseAssertionsFromYamlSequence", () => {
    describe("happy path", () => {
        it("parses a single assertion with all fields", () => {
            const documentText = `-   expression: res.status
    operator: eq
    value: expected_value
    description: status check`;

            const { commonArgs, sequence } = parse(documentText);
            const { result, errors } = parseAssertionsFromYamlSequence(
                sequence,
                commonArgs,
            );

            expect(errors).toHaveLength(0);
            expect(result?.enabled).toHaveLength(1);
            const assertion = result!.enabled[0];
            expect(assertion.properties.expression?.value).toBe("res.status");
            expect(assertion.properties.operator?.value).toBe(
                AssertionOperator.Equals,
            );
            expect(assertion.properties.value?.value).toBe("expected_value");
            expect(assertion.properties.description?.value).toBe(
                "status check",
            );
        });

        it("parses an assertion with only the mandatory fields", () => {
            const documentText = `-   expression: res.status
    operator: eq`;

            const { commonArgs, sequence } = parse(documentText);
            const { result, errors } = parseAssertionsFromYamlSequence(
                sequence,
                commonArgs,
            );

            expect(errors).toHaveLength(0);
            expect(result?.enabled).toHaveLength(1);
            const assertion = result!.enabled[0];
            expect(assertion.properties.expression?.value).toBe("res.status");
            expect(assertion.properties.operator?.value).toBe(
                AssertionOperator.Equals,
            );
            expect(assertion.properties.value).toBeUndefined();
            expect(assertion.properties.description).toBeUndefined();
        });

        it("parses multiple assertions from the sequence", () => {
            const documentText = `-   expression: res.status
    operator: eq
    value: expected_value
-   expression: res.body.id
    operator: neq
    value: some_id`;

            const { commonArgs, sequence } = parse(documentText);
            const { result, errors } = parseAssertionsFromYamlSequence(
                sequence,
                commonArgs,
            );

            expect(errors).toHaveLength(0);
            expect(result?.enabled).toHaveLength(2);
            expect(result!.enabled[0].properties.expression?.value).toBe(
                "res.status",
            );
            expect(result!.enabled[1].properties.expression?.value).toBe(
                "res.body.id",
            );
            expect(result!.enabled[1].properties.operator?.value).toBe(
                AssertionOperator.NotEquals,
            );
        });

        it("includes correct key and value ranges for parsed properties", () => {
            const documentText = `-   expression: res.status
    operator: eq`;

            const { commonArgs, sequence } = parse(documentText);
            const { result } = parseAssertionsFromYamlSequence(
                sequence,
                commonArgs,
            );

            const assertion = result!.enabled[0];
            expect(assertion.properties.expression?.keyRange).toEqual(
                getExpectedKeyRange(0, AssertionMapProperty.Expression, 4),
            );
            expect(assertion.properties.expression?.valueRange).toEqual(
                getExpectedSameLineValueRange(
                    0,
                    AssertionMapProperty.Expression,
                    "res.status",
                    4,
                ),
            );
        });
    });

    describe("missing properties", () => {
        it("reports an error for a missing mandatory key 'expression'", () => {
            const documentText = `-   operator: eq
    value: 200`;

            const { commonArgs, sequence } = parse(documentText);
            const { result, errors } = parseAssertionsFromYamlSequence(
                sequence,
                commonArgs,
            );

            expect(result?.enabled).toHaveLength(1);
            expect(
                errors.some((e) =>
                    e.message
                        .toLowerCase()
                        .includes(AssertionMapProperty.Expression),
                ),
            ).toBeTruthy();
        });

        it("reports an error for a missing mandatory key 'operator'", () => {
            const documentText = `-   expression: res.status
    value: 200`;

            const { commonArgs, sequence } = parse(documentText);
            const { result, errors } = parseAssertionsFromYamlSequence(
                sequence,
                commonArgs,
            );

            expect(result?.enabled).toHaveLength(1);
            expect(
                errors.some((e) =>
                    e.message
                        .toLowerCase()
                        .includes(AssertionMapProperty.Operator),
                ),
            ).toBeTruthy();
        });

        it("does not report an error for the missing optional key 'value'", () => {
            const documentText = `-   expression: res.status
    operator: eq`;

            const { commonArgs, sequence } = parse(documentText);
            const { errors } = parseAssertionsFromYamlSequence(
                sequence,
                commonArgs,
            );

            expect(errors).toHaveLength(0);
        });

        it("does not report an error for the missing optional key 'description'", () => {
            const documentText = `-   expression: res.status
    operator: eq
    value: expected_value`;

            const { commonArgs, sequence } = parse(documentText);
            const { errors } = parseAssertionsFromYamlSequence(
                sequence,
                commonArgs,
            );

            expect(errors).toHaveLength(0);
        });

        it("records missing optional keys in the descriptor without isMandatory", () => {
            const documentText = `-   expression: res.status
    operator: eq`;

            const { commonArgs, sequence } = parse(documentText);
            parseAssertionsFromYamlSequence(sequence, commonArgs);

            const missingKeys = getMissingKeys(commonArgs.mapDescriptors[0]);
            const missingValue = missingKeys.find(
                ({ key }) => key === AssertionMapProperty.Value,
            );
            const missingDescription = missingKeys.find(
                ({ key }) => key === AssertionMapProperty.Description,
            );
            expect(missingValue?.isMandatory).toBe(false);
            expect(missingDescription?.isMandatory).toBe(false);
        });

        it("records missing mandatory keys in the descriptor with isMandatory", () => {
            const documentText = `-   operator: eq`;

            const { commonArgs, sequence } = parse(documentText);
            parseAssertionsFromYamlSequence(sequence, commonArgs);

            const missingExpression = getMissingKeys(
                commonArgs.mapDescriptors[0],
            ).find(({ key }) => key === AssertionMapProperty.Expression);
            expect(missingExpression?.isMandatory).toBe(true);
        });
    });

    describe("operator validation", () => {
        it("accepts all valid AssertionOperator values", () => {
            for (const operator of Object.values(AssertionOperator)) {
                const documentText = `-   expression: res.status\n    operator: ${operator}`;
                const { commonArgs, sequence } = parse(documentText);
                const { errors } = parseAssertionsFromYamlSequence(
                    sequence,
                    commonArgs,
                );
                expect(errors).toHaveLength(0);
            }
        });

        it("accepts the operator 'notContains' (camel case, like in Bruno)", () => {
            const { commonArgs, sequence } = parse(
                "-   expression: res.body\n    operator: notContains\n    value: abc",
            );

            const { errors } = parseAssertionsFromYamlSequence(
                sequence,
                commonArgs,
            );

            expect(errors).toHaveLength(0);
        });

        it("reports an error for the lowercase spelling 'notcontains'", () => {
            const { commonArgs, sequence } = parse(
                "-   expression: res.body\n    operator: notcontains\n    value: abc",
            );

            const { errors } = parseAssertionsFromYamlSequence(
                sequence,
                commonArgs,
            );

            expect(errors).toHaveLength(1);
        });

        it("reports an error for an unrecognised operator value", () => {
            const documentText = `-   expression: res.status
    operator: not_a_real_op`;

            const { commonArgs, sequence } = parse(documentText);
            const { errors } = parseAssertionsFromYamlSequence(
                sequence,
                commonArgs,
            );

            expect(errors).toHaveLength(1);
        });

        it("leaves operator undefined in the result when the operator is invalid", () => {
            const documentText = `-   expression: res.status
    operator: not_a_real_op`;

            const { commonArgs, sequence } = parse(documentText);
            const { result } = parseAssertionsFromYamlSequence(
                sequence,
                commonArgs,
            );

            expect(
                result!.enabled[0].properties.operator?.value,
            ).toBeUndefined();
        });
    });

    describe("disabled", () => {
        it("splits assertions by their disabled property", () => {
            const documentText = `-   expression: res.status
    operator: eq
-   expression: res.body
    operator: eq
    disabled: true
-   expression: res.time
    operator: lt
    disabled: false`;

            const { commonArgs, sequence } = parse(documentText);
            const { result, errors } = parseAssertionsFromYamlSequence(
                sequence,
                commonArgs,
            );

            expect(errors).toHaveLength(0);
            expect(
                result!.enabled.map((a) => a.properties.expression?.value),
            ).toEqual(["res.status", "res.time"]);
            expect(
                result!.disabled.map((a) => a.properties.expression?.value),
            ).toEqual(["res.body"]);
            expect(
                result!.enabled[0].properties.disabled.field,
            ).toBeUndefined();
            expect(result!.disabled[0].properties.disabled.field?.value).toBe(
                true,
            );
        });
    });

    describe("unknown keys", () => {
        it("reports an error for an unknown key", () => {
            const documentText = `-   expression: res.status
    operator: eq
    typo: oops`;

            const { commonArgs, sequence } = parse(documentText);
            const { errors } = parseAssertionsFromYamlSequence(
                sequence,
                commonArgs,
            );

            expect(errors).toHaveLength(1);
            expect(
                errors.some((e) =>
                    e.range.equals(getExpectedKeyRange(2, "typo", 4)),
                ),
            ).toBeTruthy();
        });
    });
});

function parse(documentText: string) {
    const commonArgs = makeCommonParsingArgs(documentText);
    const sequence = parseTextIntoYamlDocument(documentText)
        .contents as YAMLSeq;
    return { commonArgs, sequence };
}
