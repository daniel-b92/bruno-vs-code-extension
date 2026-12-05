import {
    Block,
    DictionaryBlockSimpleField,
    getUnaryAssertionOperators,
    isBlockDictionaryBlock,
    isDictionaryBlockSimpleField,
    isUnaryAssertionOperator,
    parseAssertionValue,
    AssertionOperator,
} from "@global_shared";
import { DiagnosticSeverity } from "vscode-languageserver";
import { URI } from "vscode-uri";
import { DiagnosticWithCode } from "../interfaces";
import { NonBlockSpecificDiagnosticCode } from "../shared/diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { RelevantWithinAssertBlockDiagnosticCode } from "../shared/diagnosticCodes/relevantWithinAssertBlockDiagnosticCodeEnum";
import { getSortedDictionaryBlockFieldsByPosition } from "../shared/util/getSortedDictionaryBlockFieldsByPosition";

/**
 * Each field of an `assert` block has the format `<expression>: <operator> <operand>`.
 * The same expression can be asserted multiple times, so only fully identical assertions are reported as duplicates.
 */
export function getAssertBlockSpecificDiagnostics(
    filePath: string,
    block: Block,
): DiagnosticWithCode[] {
    if (!isBlockDictionaryBlock(block)) {
        return [];
    }

    const activeFields = block.content
        .filter(isDictionaryBlockSimpleField)
        .filter(
            ({ disabled, multilineValueSpecificData }) =>
                !disabled && !multilineValueSpecificData,
        );

    return [
        ...activeFields.flatMap(getDiagnosticsForAssertion),
        ...getDiagnosticsForDuplicateAssertions(filePath, activeFields),
    ];
}

function getDiagnosticsForAssertion(
    field: DictionaryBlockSimpleField,
): DiagnosticWithCode[] {
    const { operator, operand } = parseAssertionValue(
        field.value,
        field.valueRange,
    );

    if (!operator) {
        return !operand
            ? []
            : [
                  {
                      message:
                          `'${operand.text}' does not start with a known operator, so Bruno treats the whole value as 'eq ${operand.text}'. ` +
                          `Valid operators are ${Object.values(AssertionOperator).join(", ")}.`,
                      range: operand.range,
                      severity: DiagnosticSeverity.Warning,
                      code: RelevantWithinAssertBlockDiagnosticCode.NoValidOperator,
                  },
              ];
    }

    if (isUnaryAssertionOperator(operator.name) && operand) {
        return [
            {
                message: `The operator '${operator.name}' doesn't take a value, so Bruno ignores '${operand.text}'.`,
                range: operator.range,
                severity: DiagnosticSeverity.Warning,
                code: RelevantWithinAssertBlockDiagnosticCode.OperandForUnaryOperator,
            },
        ];
    }

    if (!isUnaryAssertionOperator(operator.name) && !operand) {
        return [
            {
                message:
                    `The operator '${operator.name}' needs a value. ` +
                    `Operators without a value are ${getUnaryAssertionOperators().join(", ")}.`,
                range: operator.range,
                severity: DiagnosticSeverity.Warning,
                code: RelevantWithinAssertBlockDiagnosticCode.MissingOperandForBinaryOperator,
            },
        ];
    }

    return [];
}

function getDiagnosticsForDuplicateAssertions(
    filePath: string,
    fields: DictionaryBlockSimpleField[],
): DiagnosticWithCode[] {
    const fieldsByAssertion = new Map<string, DictionaryBlockSimpleField[]>();

    for (const field of fields) {
        const assertion = `${field.key}: ${field.value.trim()}`;
        fieldsByAssertion.set(assertion, [
            ...(fieldsByAssertion.get(assertion) ?? []),
            field,
        ]);
    }

    return [...fieldsByAssertion.entries()]
        .filter(([, duplicates]) => duplicates.length > 1)
        .map(([assertion, duplicates]) => {
            const sorted = getSortedDictionaryBlockFieldsByPosition(
                duplicates,
            ) as DictionaryBlockSimpleField[];

            return {
                message: `Assertion '${assertion}' is defined ${sorted.length} times`,
                range: sorted[sorted.length - 1].keyRange,
                severity: DiagnosticSeverity.Warning,
                code: NonBlockSpecificDiagnosticCode.MultipleDefinitionsForSameKeyInDictionaryBlock,
                relatedInformation: sorted.slice(0, -1).map(({ keyRange }) => ({
                    message: `Previous definition of '${assertion}'`,
                    location: {
                        uri: URI.file(filePath).toString(),
                        range: keyRange,
                    },
                })),
            };
        });
}
