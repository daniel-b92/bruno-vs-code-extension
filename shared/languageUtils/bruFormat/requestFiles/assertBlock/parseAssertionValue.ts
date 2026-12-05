import { Position } from "../../../../fileSystem/position";
import { Range } from "../../../../fileSystem/range";
import {
    AssertionOperator,
    isAssertionOperator,
} from "../../../shared/assertions/assertionConstants";

export interface ParsedAssertionValue {
    /** Only set if the first word of the value is a known operator. */
    operator?: { name: AssertionOperator; range: Range };
    /** The rest of the value after the operator (or the whole value, if there is no known operator). */
    operand?: { text: string; range: Range };
}

/**
 * Splits the value of a field in an `assert` block like Bruno does:
 * The operator is the first word (up to the first space) and the rest is the operand.
 * If the first word is not a known operator, Bruno uses the whole value as the operand of `eq`.
 *
 * Only single-line values are supported (the value must start in the line of `valueRange.start`).
 */
export function parseAssertionValue(
    value: string,
    valueRange: Range,
): ParsedAssertionValue {
    const match = /^(\s*)(\S+)(?:(\s+)(\S.*?))?\s*$/.exec(value);

    if (!match) {
        return {};
    }

    const [, leadingSpace, firstWord, separator, rest] = match;
    const getRange = (offset: number, length: number) =>
        new Range(
            new Position(
                valueRange.start.line,
                valueRange.start.character + offset,
            ),
            new Position(
                valueRange.start.line,
                valueRange.start.character + offset + length,
            ),
        );

    if (!isAssertionOperator(firstWord)) {
        const text = value.trim();

        return {
            operand: {
                text,
                range: getRange(leadingSpace.length, text.length),
            },
        };
    }

    return {
        operator: {
            name: firstWord,
            range: getRange(leadingSpace.length, firstWord.length),
        },
        operand:
            rest === undefined
                ? undefined
                : {
                      text: rest,
                      range: getRange(
                          leadingSpace.length +
                              firstWord.length +
                              separator.length,
                          rest.length,
                      ),
                  },
    };
}
