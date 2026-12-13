import {
    BrunoFileType,
    DictionaryBlockSimpleField,
    isDictionaryBlockSimpleField,
    ItemType,
    PlainTextWithinBlock,
    Position,
    Range,
    RequestFileBlockName,
    TextDocumentHelper,
} from "../../..";
import { ParsedBlockContent } from "../bruFormat/getBlockContent";

/**
 * @returns The ranges of the JavaScript expressions in a non-code block, in which Bruno makes `bru` available:
 * the left side of assertions and the values of post-response vars.
 */
export function getExpressionRangesOfBlock(
    docHelper: TextDocumentHelper,
    { itemType }: { itemType: ItemType },
    { content, name }: { content: ParsedBlockContent; name: string },
): Range[] {
    // Bruno only supports assertions on requests.
    const isAssertBlock =
        name == RequestFileBlockName.Assertions &&
        itemType == BrunoFileType.RequestFile;

    if (
        (!isAssertBlock && name != RequestFileBlockName.PostResponseVars) ||
        !Array.isArray(content)
    ) {
        return [];
    }

    const activeFields = content
        .filter((field) => isDictionaryBlockSimpleField(field))
        .filter(({ disabled }) => !disabled);

    return isAssertBlock
        ? activeFields
              .map(({ keyRange }) => keyRange)
              .concat(getRangesOfIncompleteAssertions(content))
        : activeFields
              .map((field) => getValueRange(docHelper, field))
              .filter((range) => range != undefined);
}

/**
 * While a new assertion is typed, its line has no `:` yet (e.g. `bru.getVar("")`), so it is not parsed as a field.
 * The whole line is then the left side of the assertion.
 */
function getRangesOfIncompleteAssertions(
    content: Exclude<ParsedBlockContent, string>,
) {
    return content
        .filter(
            (field): field is PlainTextWithinBlock =>
                "text" in field && !field.text.trimStart().startsWith("~"),
        )
        .map(({ range }) => range);
}

/** For multi-line values, the lines with the surrounding `'''` are not part of the expression. */
function getValueRange(
    docHelper: TextDocumentHelper,
    { valueRange, multilineValueSpecificData }: DictionaryBlockSimpleField,
) {
    if (!multilineValueSpecificData) {
        return valueRange;
    }

    const hasClosingQuotes = !("err" in multilineValueSpecificData);
    const firstLine = valueRange.start.line + 1;
    const lastLine = valueRange.end.line - (hasClosingQuotes ? 1 : 0);

    return firstLine > lastLine
        ? undefined
        : new Range(
              new Position(firstLine, 0),
              new Position(lastLine, docHelper.getLineByIndex(lastLine).length),
          );
}
