import {
    DictionaryBlockArrayField,
    DictionaryBlockSimpleField,
    PlainTextWithinBlock,
    PlainTextWithinDictionaryArrayValue,
    Position,
    Range,
    TextDocumentHelper,
    BlockBracket,
    DictionaryBlockDescription,
    DictionaryBlockTypeAnnotation,
    DictionaryBlockTypeAnnotationValue,
    MultilineStringAdditionalData,
} from "../../..";
import { getContentRangeForArrayOrDictionaryBlock } from "../../external/bruFormat/util/getContentRangeForArrayOrDictionaryBlock";

type ParsedFieldOrLine =
    | DictionaryBlockArrayField
    | {
          field: DictionaryBlockSimpleField;
          startIndexInFile: number;
          couldBeStartofArrayField: boolean;
      }
    | DictionaryBlockDescription
    | DictionaryBlockTypeAnnotation
    | PlainTextWithinBlock;

export function parseDictionaryBlock(
    document: {
        docHelper: TextDocumentHelper;
        firstContentLine: number;
        lastContentLine: number;
    },
    blockInfos: {
        supportsDescriptions: boolean;
        supportsMultiLineValues: boolean;
        supportsTypeAnnotations: boolean;
        supportsQuotedKeys: boolean;
    },
) {
    const { docHelper, firstContentLine, lastContentLine } = document;
    const {
        supportsDescriptions,
        supportsMultiLineValues,
        supportsTypeAnnotations,
        supportsQuotedKeys,
    } = blockInfos;
    const fields: ParsedFieldOrLine[] = [];

    for (
        let lineIndex = firstContentLine;
        lineIndex <= lastContentLine;
        lineIndex++
    ) {
        const lineContent = docHelper.getLineByIndex(lineIndex);
        // A description can contain a colon (e.g. a URL), so it has to be recognized before the line is checked for a key/value pair.
        const isDescription =
            supportsDescriptions &&
            (isSingleLineDescription(lineContent) ||
                isStartOfMultilineDescription(lineContent));
        const hasSingleLineKeyValueStructure =
            !isDescription &&
            isSingleLineKeyValuePair(lineContent, supportsQuotedKeys);
        const hasMultilineKeyValueStructure =
            !isDescription &&
            supportsMultiLineValues &&
            isStartOfMultilineKeyValuePair(lineContent, supportsQuotedKeys);

        if (hasSingleLineKeyValueStructure || hasMultilineKeyValueStructure) {
            const keyAndValue = getKeyAndValueStartingInLine(
                {
                    lineIndex,
                    lineText: lineContent,
                },
                lastContentLine,
                docHelper,
                hasMultilineKeyValueStructure,
                supportsQuotedKeys,
            );

            if (!keyAndValue) {
                fields.push({
                    text: lineContent,
                    range: docHelper.getRangeForLine(lineIndex) as Range,
                });
                continue;
            }
            const field = keyAndValue;
            // Skip lines that belong to the value, in case it's a multiline value.
            lineIndex = field.valueRange.end.line;

            fields.push({
                field,
                startIndexInFile: lineIndex,
                couldBeStartofArrayField: field.value.trim() == "[",
            });

            continue;
        }

        const previousLineIndex = fields.findIndex(
            (line) =>
                wasLineParsedAsValidSimpleField(line) &&
                line.startIndexInFile == lineIndex - 1,
        );

        const IsFirstValueLineWithinArrayField =
            previousLineIndex >= 0 &&
            (
                fields[previousLineIndex] as {
                    couldBeStartofArrayField: boolean;
                }
            ).couldBeStartofArrayField &&
            !lineContent.includes(":");

        if (!IsFirstValueLineWithinArrayField) {
            if (supportsDescriptions && isSingleLineDescription(lineContent)) {
                const lineRange = docHelper.getRangeForLine(lineIndex, true);

                if (lineRange) {
                    fields.push({
                        range: lineRange,
                    } as unknown as DictionaryBlockDescription);
                }
                continue;
            }
            if (
                supportsDescriptions &&
                isStartOfMultilineDescription(lineContent)
            ) {
                const parsedLine = parseMultilineString(
                    docHelper,
                    lineIndex,
                    lastContentLine,
                );
                fields.push({
                    range: parsedLine.range,
                    multilineValueSpecificData: parsedLine.additionalData,
                });
                // Skip lines that belong to the multiline description.
                lineIndex = parsedLine.range.end.line;
                continue;
            }

            const typeAnnotationValue = supportsTypeAnnotations
                ? getTypeAnnotationValueForLine(lineContent)
                : undefined;
            if (typeAnnotationValue) {
                const lineRange = docHelper.getRangeForLine(lineIndex, true);

                if (lineRange) {
                    fields.push({
                        range: lineRange,
                        ...typeAnnotationValue,
                    });
                }
                continue;
            }

            fields.push({
                text: lineContent,
                range: docHelper.getRangeForLine(lineIndex) as Range,
            });
            continue;
        }

        // Remove previous line that was seen as a simple field since it makes more sense to be seen as the start of an array field.
        const fieldStartLine = fields.splice(previousLineIndex, 1)[0] as {
            field: DictionaryBlockSimpleField;
        };

        const {
            disabled,
            key,
            keyRange,
            valueRange: { end: valueRangeStart },
        } = fieldStartLine.field;

        const { field: arrayField } = parseArrayField(
            docHelper,
            valueRangeStart,
            lastContentLine,
            {
                disabled: disabled,
                name: key,
                range: keyRange,
            },
        );
        const fieldEndLineIndex = arrayField.arrayRange.end?.line ?? undefined;

        fields.push(arrayField);

        // Skip lines that belong to the array field
        lineIndex =
            fieldEndLineIndex && fieldEndLineIndex < lastContentLine
                ? fieldEndLineIndex
                : lastContentLine;
    }

    return {
        content: fields.map((line) =>
            wasLineParsedAsValidSimpleField(line) ? line.field : line,
        ),
        contentRange: getContentRangeForArrayOrDictionaryBlock(
            firstContentLine,
            BlockBracket.ClosingBracketForDictionaryOrTextBlock,
            lastContentLine + 1,
            docHelper.getLineByIndex(lastContentLine + 1),
        ),
    };
}

function parseArrayField(
    fullFileDocumentHelper: TextDocumentHelper,
    arrayStart: Position,
    lastBlockContentLine: number,
    parsedKey: { disabled: boolean; name: string; range: Range },
): { field: DictionaryBlockArrayField } {
    let arrayEndPosition: Position | undefined = undefined;
    let lineIndex = arrayStart.line + 1;

    const parsedValues: { content: string; range: Range; lineIndex: number }[] =
        [];

    const parsedPlainTextLines: {
        parsedLine: PlainTextWithinDictionaryArrayValue;
        lineIndex: number;
    }[] = [];

    while (lineIndex <= lastBlockContentLine) {
        const line = fullFileDocumentHelper.getLineByIndex(lineIndex);
        const isEndOfArrayField = line.trim() == "]";

        if (isEndOfArrayField) {
            arrayEndPosition = new Position(lineIndex, line.indexOf("]"));
        } else if (line.match(/^\s*$/)) {
            // Do not count a line that only contains whitespaces as a line with a real value.
            parsedPlainTextLines.push({
                parsedLine: {
                    text: line,
                    range: new Range(
                        new Position(lineIndex, 0),
                        new Position(lineIndex, line.length),
                    ),
                },
                lineIndex,
            });
        } else {
            const content = line.trim();
            const contentStartIndex = line.indexOf(content);
            const contentEndIndex = contentStartIndex + content.length;

            parsedValues.push({
                content,
                range: new Range(
                    new Position(lineIndex, contentStartIndex),
                    new Position(lineIndex, contentEndIndex),
                ),
                lineIndex,
            });
        }

        if (arrayEndPosition) {
            break;
        }

        lineIndex++;
    }

    return {
        field: {
            disabled: parsedKey.disabled,
            key: parsedKey.name,
            keyRange: parsedKey.range,
            arrayRange: { start: arrayStart, end: arrayEndPosition },
            values: parsedValues.map(({ content, range }) => ({
                content,
                range,
            })),
            plainTextWithinValues: parsedPlainTextLines.map(
                ({ parsedLine: line }) => line,
            ),
        },
    };
}

function wasLineParsedAsValidSimpleField(
    parsedLine: ParsedFieldOrLine,
): parsedLine is {
    field: DictionaryBlockSimpleField;
    startIndexInFile: number;
    couldBeStartofArrayField: boolean;
} {
    return "couldBeStartofArrayField" in parsedLine;
}

function isSingleLineDescription(lineText: string) {
    return /^\s*@description\(('''(?:(?!''').)*'''|'[^']*'|"(\\"|[^"])*")\)\s*$/.test(
        lineText,
    );
}

function isStartOfMultilineDescription(lineContent: string) {
    return /^\s*@description\('''.*$/.test(lineContent);
}

function getTypeAnnotationValueForLine(lineText: string) {
    const pattern = /^\s*@(number|boolean|object)\s*$/;
    const matches = pattern.exec(lineText);

    return matches && matches.length > 1
        ? { value: matches[1] as DictionaryBlockTypeAnnotationValue }
        : undefined;
}

function isSingleLineKeyValuePair(
    lineText: string,
    supportsQuotedKeys: boolean,
) {
    return getSingleLineKeyValuePairPattern(supportsQuotedKeys).test(lineText);
}

function isStartOfMultilineKeyValuePair(
    lineContent: string,
    supportsQuotedKeys: boolean,
) {
    return new RegExp(
        `^\\s*(${getKeyPattern(supportsQuotedKeys)})\\s*:\\s*'''.*$`,
    ).test(lineContent);
}

/**
 * Pattern for the key of a dictionary block field, without the separating colon.
 * In blocks that support quoted keys, Bruno writes keys that contain a colon, a space,
 * a double quote or a brace in double quotes (e.g. `"filter:name"`), with `\"` for a double quote in the key.
 * The quoted alternative has to come first, so that a colon inside the quotes does not end the key.
 */
function getKeyPattern(supportsQuotedKeys: boolean) {
    return supportsQuotedKeys ? `~?"(?:\\\\"|[^"])*"|[^:]+` : `[^:]+`;
}

function getKeyAndValueStartingInLine(
    firstLine: {
        lineIndex: number;
        lineText: string;
    },
    lastBlockContentLine: number,
    fullDocHelper: TextDocumentHelper,
    isMultilineValue: boolean,
    supportsQuotedKeys: boolean,
): DictionaryBlockSimpleField | undefined {
    const { lineIndex: firstLineIndex, lineText: firstLineText } = firstLine;
    const keyFromLine = getKeyFromLine(
        firstLineText,
        firstLineIndex,
        supportsQuotedKeys,
    );

    if (!keyFromLine) {
        return undefined;
    }
    const { separatorIndex, ...keyWithRange } = keyFromLine;

    if (!isMultilineValue) {
        const matches =
            getSingleLineKeyValuePairPattern(supportsQuotedKeys).exec(
                firstLineText,
            );

        if (!matches || matches.length < 3) {
            return undefined;
        }

        const value = matches[2];
        const valueStartIndex = value
            ? firstLineText.indexOf(value, separatorIndex + 1)
            : separatorIndex;

        return {
            ...keyWithRange,
            value,
            valueRange: new Range(
                new Position(firstLineIndex, valueStartIndex),
                new Position(firstLineIndex, valueStartIndex + value.length),
            ),
        };
    }

    const {
        range: valueRange,
        value,
        additionalData,
    } = parseMultilineString(
        fullDocHelper,
        firstLineIndex,
        lastBlockContentLine,
    );
    return {
        ...keyWithRange,
        value,
        valueRange,
        multilineValueSpecificData: additionalData,
    };
}

function getKeyFromLine(
    lineContent: string,
    lineIndex: number,
    supportsQuotedKeys: boolean,
) {
    if (supportsQuotedKeys) {
        const quotedMatches = /^(\s*)(~?)("(?:\\"|[^"])*")\s*:/.exec(
            lineContent,
        );

        if (quotedMatches) {
            const [, leadingWhitespace, disabledMarker, quotedKey] =
                quotedMatches;
            // The quotes are not part of the key, and `\"` stands for a double quote in the key.
            const key = quotedKey
                .substring(1, quotedKey.length - 1)
                .replaceAll('\\"', '"');
            const keyStartIndex =
                leadingWhitespace.length + disabledMarker.length;

            return {
                disabled: disabledMarker == "~",
                key,
                // The range covers the key as written, including the quotes.
                keyRange: new Range(
                    new Position(lineIndex, keyStartIndex),
                    new Position(lineIndex, keyStartIndex + quotedKey.length),
                ),
                separatorIndex: lineContent.indexOf(
                    ":",
                    keyStartIndex + quotedKey.length,
                ),
            };
        }
    }

    const matches = /^\s*([^:]+)\s*:/.exec(lineContent);

    if (!matches || matches.length < 2) {
        return undefined;
    }

    const rawKey = matches[1].trimEnd();
    const isDisabled = rawKey.startsWith("~");
    const key = isDisabled ? rawKey.substring(1) : rawKey;
    const keyStartIndex = lineContent.indexOf(key);
    const keyEndIndex = keyStartIndex + key.length;

    return {
        disabled: isDisabled,
        key,
        keyRange: new Range(
            new Position(lineIndex, keyStartIndex),
            new Position(lineIndex, keyEndIndex),
        ),
        separatorIndex: lineContent.indexOf(":"),
    };
}

function parseMultilineString(
    fullFileDocumentHelper: TextDocumentHelper,
    stringStartLine: number,
    lastBlockContentLine: number,
): {
    value: string;
    range: Range;
    additionalData: MultilineStringAdditionalData;
} {
    const surroundingQuotes = getSurroundingQuotesForMultilineString();
    const startLineContent =
        fullFileDocumentHelper.getLineByIndex(stringStartLine);
    const startCharIncludingQuotes =
        startLineContent.lastIndexOf(surroundingQuotes);
    const stringStartPosition = new Position(
        stringStartLine,
        startCharIncludingQuotes,
    );
    const invalidIncludedTextInOpeningLine =
        determineNonWhitespaceTextAfterMultilineQuotes(
            startLineContent,
            stringStartLine,
            startCharIncludingQuotes,
        );

    // Skip the line with the opening quotes for parsing the content.
    let lineIndex = stringStartLine + 1;

    while (lineIndex <= lastBlockContentLine) {
        const line = fullFileDocumentHelper.getLineByIndex(lineIndex);
        const isEndOfString = line.includes("'''");

        if (isEndOfString) {
            const quotesStartIndex = line.indexOf(surroundingQuotes);
            const endCharAfterQuotes =
                quotesStartIndex + surroundingQuotes.length;
            const stringEndPosition = new Position(
                lineIndex,
                endCharAfterQuotes,
            );
            const range = new Range(stringStartPosition, stringEndPosition);

            const invalidIncludedTextInClosingLine =
                determineNonWhitespaceTextBeforeMultilineQuotes(
                    line,
                    lineIndex,
                    quotesStartIndex,
                );
            const tailingTextAfterClosingQuotes =
                line.trimEnd().length == endCharAfterQuotes
                    ? undefined
                    : new Range(
                          new Position(lineIndex, endCharAfterQuotes),
                          new Position(lineIndex, line.length),
                      );

            return {
                value: fullFileDocumentHelper.getText(range),
                range,
                additionalData: {
                    tailingTextAfterClosingQuotes,
                    invalidIncludedTextInClosingLine,
                    invalidIncludedTextInOpeningLine,
                },
            };
        }

        lineIndex++;
    }

    // Case, where there are no closing quotes, so the value ends only due to the end of the block.
    const range = new Range(
        stringStartPosition,
        fullFileDocumentHelper.getRangeForLine(lastBlockContentLine)?.end ??
            new Position(lastBlockContentLine + 1, 0),
    );

    return {
        additionalData: { err: "missingClosingQuotes" },
        range,
        value: fullFileDocumentHelper.getText(range),
    };
}

function determineNonWhitespaceTextBeforeMultilineQuotes(
    lineContent: string,
    lineIndex: number,
    quotesStartIndex: number,
) {
    const textBeforeQuotes = lineContent.substring(0, quotesStartIndex);
    const trimmed = textBeforeQuotes.trim();

    if (trimmed.length == 0) {
        return undefined;
    }
    const startIndex = textBeforeQuotes.indexOf(trimmed);
    return startIndex >= 0
        ? new Range(
              new Position(lineIndex, startIndex),
              new Position(lineIndex, startIndex + trimmed.length),
          )
        : undefined;
}

function determineNonWhitespaceTextAfterMultilineQuotes(
    lineContent: string,
    lineIndex: number,
    quotesStartIndex: number,
) {
    const textAfterQuotesStartIndex =
        quotesStartIndex + getSurroundingQuotesForMultilineString().length;
    const textAfterQuotes = lineContent.substring(textAfterQuotesStartIndex);
    const trimmed = textAfterQuotes.trim();

    if (trimmed.length == 0) {
        return undefined;
    }
    const startIndexWithinTextAfterQuotes = textAfterQuotes.indexOf(trimmed);
    return startIndexWithinTextAfterQuotes >= 0
        ? new Range(
              new Position(
                  lineIndex,
                  textAfterQuotesStartIndex + startIndexWithinTextAfterQuotes,
              ),
              new Position(
                  lineIndex,
                  textAfterQuotesStartIndex +
                      startIndexWithinTextAfterQuotes +
                      trimmed.length,
              ),
          )
        : undefined;
}

function getSingleLineKeyValuePairPattern(supportsQuotedKeys: boolean) {
    return new RegExp(
        `^\\s*(${getKeyPattern(supportsQuotedKeys)})\\s*:\\s*(\\S+.*?|.{0})\\s*$`,
    );
}

function getSurroundingQuotesForMultilineString() {
    return "'''";
}
