import {
    EnvironmentFileBlockName,
    getBlockStartPatternByName,
    getNonBlockSpecificBlockStartPattern,
    Position,
    Range,
    RequestFileBlockName,
    SettingsFileSpecificBlock,
    TextOutsideOfBlocks,
} from "@global_shared";
import { DiagnosticWithCode } from "../../../interfaces";
import { NonBlockSpecificDiagnosticCode } from "../../diagnosticCodes/nonBlockSpecificDiagnosticCodeEnum";
import { URI } from "vscode-uri";
import { DiagnosticSeverity } from "vscode-languageserver";

interface InvalidLineGroup {
    range: Range;
    firstLine: string;
}

export function checkThatNoTextExistsOutsideOfBlocks(
    filePath: string,
    allTextOutsideOfBlocks: TextOutsideOfBlocks[],
    allowedTopLevelFieldNames: string[] = [],
): DiagnosticWithCode | undefined {
    const allowedFieldLinePattern =
        allowedTopLevelFieldNames.length > 0
            ? new RegExp(
                  `^\\s*(${allowedTopLevelFieldNames.join("|")})\\s*:.*$`,
              )
            : undefined;

    const relevantGroups = allTextOutsideOfBlocks.flatMap((chunk) =>
        getInvalidLineGroupsWithinChunk(chunk, allowedFieldLinePattern),
    );

    if (relevantGroups.length == 0) {
        return undefined;
    } else {
        relevantGroups.sort(
            ({ range: { start: start1 } }, { range: { start: start2 } }) =>
                start1.line - start2.line ||
                start1.character - start2.character,
        );

        const range = new Range(
            relevantGroups[0].range.start,
            relevantGroups[relevantGroups.length - 1].range.end,
        );

        const diagnostic: DiagnosticWithCode = {
            message: getMessage(relevantGroups[0].firstLine),
            range,
            relatedInformation:
                relevantGroups.length > 1
                    ? relevantGroups.map(({ range }) => ({
                          message: `Text outside of blocks`,
                          location: {
                              uri: URI.file(filePath).toString(),
                              range,
                          },
                      }))
                    : undefined,
            severity: DiagnosticSeverity.Error,
            code: NonBlockSpecificDiagnosticCode.TextOutsideOfBlocks,
        };

        return diagnostic;
    }
}

function getInvalidLineGroupsWithinChunk(
    chunk: TextOutsideOfBlocks,
    allowedFieldLinePattern: RegExp | undefined,
): InvalidLineGroup[] {
    const lines = chunk.text.split(/\r\n|\n/);
    const isLineValid = (line: string) =>
        /^\s*$/.test(line) ||
        (allowedFieldLinePattern != undefined &&
            allowedFieldLinePattern.test(line));

    const result: InvalidLineGroup[] = [];
    let currentGroupStart: number | undefined;

    for (let lineOffset = 0; lineOffset < lines.length; lineOffset++) {
        if (isLineValid(lines[lineOffset])) {
            if (currentGroupStart != undefined) {
                result.push({
                    range: buildRangeForLineGroup(
                        chunk,
                        lines,
                        currentGroupStart,
                        lineOffset - 1,
                    ),
                    firstLine: lines[currentGroupStart],
                });
                currentGroupStart = undefined;
            }

            continue;
        }

        if (currentGroupStart == undefined) {
            currentGroupStart = lineOffset;
        }
    }

    if (currentGroupStart != undefined) {
        result.push({
            range: buildRangeForLineGroup(
                chunk,
                lines,
                currentGroupStart,
                lines.length - 1,
            ),
            firstLine: lines[currentGroupStart],
        });
    }

    return result;
}

function buildRangeForLineGroup(
    chunk: TextOutsideOfBlocks,
    lines: string[],
    startLineOffset: number,
    endLineOffset: number,
): Range {
    const startCharacter =
        startLineOffset == 0 ? chunk.range.start.character : 0;
    const endCharacter =
        endLineOffset == lines.length - 1
            ? chunk.range.end.character
            : lines[endLineOffset].length;

    return new Range(
        new Position(chunk.range.start.line + startLineOffset, startCharacter),
        new Position(chunk.range.start.line + endLineOffset, endCharacter),
    );
}

function getMessage(firstLineContent: string) {
    const commonMessage = "Text outside of blocks is not allowed.";

    const firstLineContainsBlockStart =
        getNonBlockSpecificBlockStartPattern().test(firstLineContent);

    if (!firstLineContainsBlockStart) {
        return commonMessage;
    }

    const blockWithStartMatchingFirstLine = (
        Object.values(RequestFileBlockName) as string[]
    )
        .concat(Object.values(SettingsFileSpecificBlock))
        .concat(Object.values(EnvironmentFileBlockName))
        .find((blockName) =>
            getBlockStartPatternByName(blockName).test(firstLineContent),
        );

    return blockWithStartMatchingFirstLine
        ? `${commonMessage} Are you maybe missing a bracket for closing the block '${blockWithStartMatchingFirstLine}'?`
        : commonMessage;
}
