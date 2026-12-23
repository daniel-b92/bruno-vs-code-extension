import { tokTypes } from "acorn";
import {
    isNameToken,
    JavascriptToken,
    tokenizeJavascript,
} from "../../../internal/shared/tokenizeJavascript";

export interface TestDefinition {
    name: string;
    /** Offset of the call within the content. */
    offset: number;
}

/**
 * Finds all calls like `test("name", ...)`. Calls, whose name is not a string literal without substitutions, are skipped.
 */
export function findTestDefinitions(content: string): TestDefinition[] {
    const tokens = tokenizeJavascript(content);

    return tokens.flatMap((token, index) => {
        const previousToken = tokens[index - 1];
        const openingBracket = tokens[index + 1];

        if (
            !isNameToken(token) ||
            content.substring(token.start, token.end) != "test" ||
            // E.g. the method of a regular expression (`/a/.test("a")`)
            previousToken?.type == tokTypes.dot ||
            previousToken?.type == tokTypes.questionDot ||
            openingBracket?.type != tokTypes.parenL
        ) {
            return [];
        }

        const name = getStringArgumentStartingAt(tokens, index + 2);

        return name == undefined ? [] : [{ name, offset: token.start }];
    });
}

/** @returns `undefined`, if the argument is not only a string literal or a template literal without substitutions. */
function getStringArgumentStartingAt(tokens: JavascriptToken[], index: number) {
    const [first, second, third] = tokens.slice(index, index + 3);
    const isTemplate =
        first?.type == tokTypes.backQuote &&
        second?.type == tokTypes.template &&
        third?.type == tokTypes.backQuote;

    if (first?.type != tokTypes.string && !isTemplate) {
        return undefined;
    }

    const next = tokens[index + (isTemplate ? 3 : 1)];

    return next?.type == tokTypes.comma || next?.type == tokTypes.parenR
        ? String((isTemplate ? second : first).value)
        : undefined;
}
