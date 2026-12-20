import {
    BlockBracket,
    MetaBlockKey,
    Position,
    RequestType,
    TextDocumentHelper,
    getFieldFromMetaBlock,
    getGrpcScriptBlocks,
    getNonBlockSpecificBlockStartPattern,
    isDictionaryBlockSimpleField,
    shouldBeArrayBlock,
    shouldBeCodeBlock,
} from "../../..";
import { findBlockEnd } from "../../internal/bruFormat/findBlockEnd";

export interface BruCodeBlockBounds {
    name: string;
    /** The position of the opening bracket (at the end of the line with the block name). */
    openingBracket: Position;
    /** The closing bracket is always the first character of its line. Undefined if the block is not closed, so that it extends to the end of the file. */
    closingBracket?: Position;
}

/**
 * Returns the positions of the brackets of all code blocks (e.g. `tests` or `script:pre-request`) in the order of the file.
 *
 * Other than `parseBruFile`, it does not parse the content of any block, so it is cheap enough to be used for every change of a file.
 * It also does not stop at blocks that cannot be parsed. Only a block without closing bracket extends to the end of the file, so that no more blocks are found after it.
 * Like for all other blocks, the first line that only consists of the closing bracket ends a code block.
 */
export function getCodeBlockBoundsFromBruFile(
    docHelper: TextDocumentHelper,
): BruCodeBlockBounds[] {
    const result: BruCodeBlockBounds[] = [];
    const blockStartPattern = getNonBlockSpecificBlockStartPattern();

    for (let lineIndex = 0; lineIndex < docHelper.getLineCount(); lineIndex++) {
        const line = docHelper.getLineByIndex(lineIndex);
        const name = blockStartPattern.exec(line)?.[1];

        if (name == undefined) {
            continue;
        }

        const isArrayBlock = shouldBeArrayBlock(name);
        const closingBracketLine = findBlockEnd(
            docHelper,
            lineIndex + 1,
            isArrayBlock,
        )?.line;

        if (shouldBeCodeBlock(name)) {
            result.push({
                name,
                openingBracket: new Position(
                    lineIndex,
                    line.lastIndexOf(
                        isArrayBlock
                            ? BlockBracket.OpeningBracketForArrayBlock
                            : BlockBracket.OpeningBracketForDictionaryOrTextBlock,
                    ),
                ),
                closingBracket:
                    closingBracketLine == undefined
                        ? undefined
                        : new Position(closingBracketLine, 0),
            });
        }

        if (closingBracketLine == undefined) {
            break;
        }

        // Skips the content of the block, since it cannot contain other blocks.
        lineIndex = closingBracketLine;
    }

    return result;
}

/**
 * Only gRPC requests can have gRPC-specific code blocks, but other code blocks (e.g. `tests`) are available for gRPC requests as well.
 * A file with a gRPC-specific code block is treated as a gRPC request even if the type in the meta block is missing (e.g. while it is still being written).
 *
 * @param codeBlocks The code blocks of the file, if they have already been determined (see `getCodeBlockBoundsFromBruFile`).
 */
export function isGrpcRequestInBruFile(
    docHelper: TextDocumentHelper,
    codeBlocks: BruCodeBlockBounds[] = getCodeBlockBoundsFromBruFile(docHelper),
) {
    const grpcBlockNames: string[] = getGrpcScriptBlocks();
    const typeField = getFieldFromMetaBlock(docHelper, MetaBlockKey.Type);

    return (
        codeBlocks.some(({ name }) => grpcBlockNames.includes(name)) ||
        (typeField != undefined &&
            isDictionaryBlockSimpleField(typeField) &&
            typeField.value == RequestType.Grpc)
    );
}
