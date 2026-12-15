import {
    ArrayBlockField,
    PlainTextWithinBlock,
    Position,
    Range,
    TextDocumentHelper,
    BlockBracket,
} from "../../..";
import { getContentRangeForArrayOrDictionaryBlock } from "../../external/bruFormat/util/getContentRangeForArrayOrDictionaryBlock";

export function parseArrayBlock(
    docHelper: TextDocumentHelper,
    firstContentLine: number,
    lastContentLine: number,
) {
    const lineWithClosingBracketIndex = lastContentLine + 1;
    const contentRange = getContentRangeForArrayOrDictionaryBlock(
        firstContentLine,
        BlockBracket.ClosingBracketForArrayBlock,
        lineWithClosingBracketIndex,
        docHelper.getLineByIndex(lineWithClosingBracketIndex),
    );

    const linesWithBlockContent =
        firstContentLine >= docHelper.getLineCount()
            ? []
            : docHelper
                  .getAllLines(firstContentLine)
                  .filter(({ index }) => index <= lastContentLine);

    const content: (ArrayBlockField | PlainTextWithinBlock)[] = [];
    const nonBlankContentLines = linesWithBlockContent.filter(
        ({ content }) => content.trim().length > 0,
    );
    const lastNonBlankLineIndex =
        nonBlankContentLines.length > 0
            ? nonBlankContentLines[nonBlankContentLines.length - 1].index
            : -1;

    for (const { index, content: lineContent } of linesWithBlockContent) {
        // Bruno allows blank lines between the entries and before the closing bracket.
        if (lineContent.trim().length === 0) {
            continue;
        }

        content.push(
            matchesArrayBlockLinePattern(
                lineContent,
                index === lastNonBlankLineIndex,
            )
                ? getArrayEntryFromLine(index, lineContent)
                : {
                      text: lineContent,
                      range: docHelper.getRangeForLine(index) as Range,
                  },
        );
    }

    return { content, contentRange };
}

const matchesArrayBlockLinePattern = (
    lineText: string,
    isLastNonBlankLine: boolean,
) => {
    const trimmed = lineText.trim();
    if (/^~/.test(trimmed)) return true;
    // Bruno requires a comma between values and only allows it to be missing after the
    // last value, so a forgotten comma keeps being reported. Whitespace before the comma
    // is accepted, as `arrayvalue stnl* ","` allows it.
    return isLastNonBlankLine
        ? /^[a-zA-Z0-9-_\\.]+\s*,?$/.test(trimmed)
        : /^[a-zA-Z0-9-_\\.]+\s*,$/.test(trimmed);
};

const getArrayEntryFromLine = (
    lineIndex: number,
    lineText: string,
): ArrayBlockField => {
    const isDisabled = lineText.trimStart().startsWith("~");
    const withTrimmedStart = isDisabled
        ? lineText.trimStart().slice(1)
        : lineText.trimStart();
    const withTrimmedEnd = withTrimmedStart.trimEnd();
    // Bruno allows a trailing comma after the last entry.
    const entry = withTrimmedEnd.endsWith(",")
        ? withTrimmedEnd.slice(0, -1).trimEnd()
        : withTrimmedEnd;

    const entryStartIndex =
        entry.length > 0 ? lineText.indexOf(entry) : lineText.length;
    const entryEndIndex = entryStartIndex + entry.length;

    return {
        disabled: isDisabled,
        entry,
        entryRange: new Range(
            new Position(lineIndex, entryStartIndex),
            new Position(lineIndex, entryEndIndex),
        ),
    };
};
