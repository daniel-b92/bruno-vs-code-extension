import {
    Block,
    DictionaryBlockSimpleField,
    findSimilarAssertionOperator,
    getUnaryAssertionOperators,
    isAssertionOperator,
    Position,
    Range,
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
        return operand ? [getDiagnosticForMissingOperator(operand)] : [];
    }

    if (isUnaryAssertionOperator(operator.name) && operand) {
        return [
            {
                message: `The operator '${operator.name}' doesn't take a value, so Bruno ignores '${operand.text}'.`,
                range: operand.range,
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

/**
 * A value without a known operator is valid, because Bruno uses `eq` for it (e.g. `res.status: 200`).
 * It is only a warning if the first word looks like a misspelled operator (e.g. `notcontains abc`).
 */
function getDiagnosticForMissingOperator(
    operand: NonNullable<ReturnType<typeof parseAssertionValue>["operand"]>,
): DiagnosticWithCode {
    const [firstWord, ...otherWords] = operand.text.split(" ");
    const suggestedOperator = findSimilarAssertionOperator(
        firstWord,
        otherWords.length > 0,
    );

    if (!suggestedOperator) {
        return {
            message: `No operator is specified, so Bruno uses 'eq ${operand.text}'.`,
            range: operand.range,
            severity: DiagnosticSeverity.Hint,
            code: RelevantWithinAssertBlockDiagnosticCode.ValueWithoutOperator,
        };
    }

    const data: AssertionOperatorDiagnosticData = { suggestedOperator };

    return {
        message:
            `'${firstWord}' is not a known operator, so Bruno treats the whole value as 'eq ${operand.text}'. ` +
            `Did you mean '${suggestedOperator}'?`,
        range: new Range(
            operand.range.start,
            new Position(
                operand.range.start.line,
                operand.range.start.character + firstWord.length,
            ),
        ),
        severity: DiagnosticSeverity.Warning,
        code: RelevantWithinAssertBlockDiagnosticCode.MisspelledOperator,
        data,
    };
}

/** Data of the diagnostics for misspelled operators, which is needed for the quick fix. */
export interface AssertionOperatorDiagnosticData {
    suggestedOperator: AssertionOperator;
}

export function isAssertionOperatorDiagnosticData(
    data: unknown,
): data is AssertionOperatorDiagnosticData {
    return (
        typeof data == "object" &&
        data !== null &&
        isAssertionOperator(
            (data as AssertionOperatorDiagnosticData).suggestedOperator,
        )
    );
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
