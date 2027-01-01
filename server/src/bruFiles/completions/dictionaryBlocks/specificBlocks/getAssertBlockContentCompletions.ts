import {
    Block,
    AssertionOperator,
    getCommonAssertionExpressions,
    isAssertionOperator,
    isDictionaryBlockSimpleField,
    isUnaryAssertionOperator,
    Position,
    Range,
} from "@global_shared";
import { CompletionItem } from "vscode-languageserver";
import { LanguageFeatureBaseRequest } from "../../../../shared";
import { getCompletionsForKeys } from "../generic/getCompletionsForKeys";

export function getAssertBlockContentCompletions(
    request: LanguageFeatureBaseRequest,
    block: Block,
): CompletionItem[] {
    return (
        getCompletionsForKeys(
            request,
            block,
            { mandatory: [], optional: getCommonAssertionExpressions() },
            undefined,
            // The same expression can be asserted multiple times with different operators.
            { keysCanBeRepeated: true, hideOptionalLabel: true },
        ) ?? getOperatorCompletions(request, block)
    );
}

/**
 * Bruno splits the value of an assertion at the first space into the operator and the operand.
 * Therefore only the first word of the value is replaced, so that an existing operand is kept.
 * If the first word is no operator and the cursor is not at its end (e.g. `res.status: |200`),
 * the word is the operand of an assertion without operator, so the operator is inserted before it instead.
 */
function getOperatorCompletions(
    { documentHelper, position }: LanguageFeatureBaseRequest,
    { content }: Block,
): CompletionItem[] {
    if (
        Array.isArray(content) &&
        content.some(
            (field) =>
                isDictionaryBlockSimpleField(field) &&
                field.multilineValueSpecificData &&
                field.valueRange.contains(position),
        )
    ) {
        return [];
    }

    const { line, character } = position;
    const lineText = documentHelper.getLineByIndex(line);
    // Disabled assertions (starting with `~`) and descriptions (starting with `@`) are no assertions.
    const match = /^(\s*[^\s~@:][^:]*:)(\s*)([^ ]*)/.exec(lineText);

    if (!match) {
        return [];
    }

    const [, keyWithColon, whitespaceAfterColon, firstWord] = match;
    const colonIndex = keyWithColon.length - 1;
    const firstWordStart = keyWithColon.length + whitespaceAfterColon.length;
    const firstWordEnd = firstWordStart + firstWord.length;

    if (
        character <= colonIndex ||
        character > firstWordEnd ||
        // The cursor is within a variable reference (an assertion without operator).
        lineText.slice(firstWordStart, character).includes("{")
    ) {
        return [];
    }

    const firstWordIsOperatorOrBeingTyped =
        isAssertionOperator(firstWord) || character == firstWordEnd;
    const rangeToReplace = new Range(
        new Position(line, colonIndex + 1),
        new Position(
            line,
            firstWordIsOperatorOrBeingTyped ? firstWordEnd : firstWordStart,
        ),
    );

    return Object.values(AssertionOperator).map((operator) => ({
        label: operator,
        detail: isUnaryAssertionOperator(operator)
            ? "no value needed"
            : undefined,
        textEdit: {
            newText: firstWordIsOperatorOrBeingTyped
                ? ` ${operator}`
                : ` ${operator} `,
            range: rangeToReplace,
        },
    }));
}
