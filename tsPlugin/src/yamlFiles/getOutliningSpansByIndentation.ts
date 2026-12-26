import type * as ts from "typescript/lib/tsserverlibrary";
import { getTypescript } from "../typescriptModule";

interface Block {
    indentation: number;
    /** The line below the last line of the block. */
    endAbove: number;
    line: number;
}

interface LineRange {
    startLine: number;
    endLine: number;
    isMarkedRegion: boolean;
}

/** YAML does not allow tabs for indentation, so this only matters for the content of block scalars. */
const tabSize = 2;
/** The markers for regions from VS Code's language configuration for Yaml. */
const regionStart = /^\s*#\s*region\b/;
const regionEnd = /^\s*#\s*endregion\b/;
/** The indentation of the block that is added for the end of a region, until its start is found. */
const indentationOfRegion = -2;

/**
 * Returns the outlining spans that correspond to the ranges which VS Code folds by indentation in Yaml files.
 * This follows the implementation in VS Code (`computeRanges` in `indentRangeProvider.ts`), with `offSide` being set for Yaml.
 */
export function getOutliningSpansByIndentation(
    fileContent: string,
): ts.OutliningSpan[] {
    const lineStarts = [
        0,
        ...Array.from(
            fileContent.matchAll(/\r\n|\r|\n/g),
            ({ 0: lineBreak, index }) => index + lineBreak.length,
        ),
    ];

    return getLineRanges(fileContent.split(/\r\n|\r|\n/)).map(
        ({ startLine, endLine, isMarkedRegion }) => {
            // For spans ending at the start of a line, VS Code folds that line as well, regardless of its content.
            const textSpan = getTypescript().createTextSpanFromBounds(
                lineStarts[startLine],
                lineStarts[endLine],
            );
            const { Region, Code } = getTypescript().OutliningSpanKind;

            return {
                textSpan,
                hintSpan: textSpan,
                bannerText: "...",
                autoCollapse: false,
                kind: isMarkedRegion ? Region : Code,
            };
        },
    );
}

/** The lines are processed from the last to the first one. */
function getLineRanges(lines: string[]) {
    const ranges: LineRange[] = [];
    const blocks: Block[] = [
        { indentation: -1, endAbove: lines.length, line: lines.length },
    ];

    for (let line = lines.length - 1; line >= 0; line--) {
        const indentation = getIndentation(lines[line]);
        let block = blocks[blocks.length - 1];

        if (indentation == undefined) {
            // Empty lines are not part of the block above them.
            block.endAbove = line;
            continue;
        }

        if (regionEnd.test(lines[line])) {
            blocks.push({
                indentation: indentationOfRegion,
                endAbove: line,
                line,
            });
            continue;
        }

        if (regionStart.test(lines[line])) {
            const indexOfRegion = blocks.findLastIndex(
                (other) => other.indentation == indentationOfRegion,
            );

            if (indexOfRegion > 0) {
                blocks.length = indexOfRegion + 1;
                block = blocks[indexOfRegion];
                ranges.push({
                    startLine: line,
                    endLine: block.line,
                    isMarkedRegion: true,
                });
                Object.assign(block, { indentation, endAbove: line, line });
                continue;
            }
        }

        if (block.indentation > indentation) {
            do {
                blocks.pop();
                block = blocks[blocks.length - 1];
            } while (block.indentation > indentation);

            const endLine = block.endAbove - 1;

            if (endLine > line) {
                ranges.push({
                    startLine: line,
                    endLine,
                    isMarkedRegion: false,
                });
            }
        }

        if (block.indentation == indentation) {
            block.endAbove = line;
        } else {
            blocks.push({ indentation, endAbove: line, line });
        }
    }

    return ranges.reverse();
}

/** Returns `undefined` for lines that only contain whitespace. */
function getIndentation(line: string) {
    const leadingWhitespace = /^[ \t]*/.exec(line)![0];

    if (leadingWhitespace.length == line.length) {
        return undefined;
    }

    return Array.from(leadingWhitespace).reduce(
        (width, character) =>
            character == "\t" ? width + tabSize - (width % tabSize) : width + 1,
        0,
    );
}
