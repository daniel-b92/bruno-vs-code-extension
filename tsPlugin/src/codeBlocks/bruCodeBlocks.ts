import {
    BruCodeBlockBounds,
    RequestFileBlockName,
    TextDocumentHelper,
    getCodeBlockBoundsFromBruFile,
    isGrpcRequestInBruFile,
} from "@global_shared";

export interface BruCodeBlockIndizes {
    blockName: RequestFileBlockName;
    /** The index directly after the opening bracket. */
    startIndex: number;
    /** The index directly after the closing bracket. For blocks without closing bracket, it is the end of the file. */
    endIndex: number;
    hasClosingBracket: boolean;
}

/**
 * The blocks are found like for the other features of the extension (see `getCodeBlockBoundsFromBruFile`).
 * All code blocks are returned, even if several blocks have the same name.
 */
export function getCodeBlockIndizesForBruFile(fileContent: string) {
    const docHelper = new TextDocumentHelper(fileContent);

    return mapToIndizes(
        docHelper,
        getCodeBlockBoundsFromBruFile(docHelper),
        fileContent,
    );
}

/**
 * Same as `getCodeBlockIndizesForBruFile`, but also determines whether the file is a gRPC request (only they can have gRPC-specific code blocks, but other code blocks like `tests` are available for them as well).
 * The file only needs to be analyzed once.
 */
export function getCodeBlocksAndRequestTypeForBruFile(fileContent: string) {
    const docHelper = new TextDocumentHelper(fileContent);
    const bounds = getCodeBlockBoundsFromBruFile(docHelper);

    return {
        codeBlocks: mapToIndizes(docHelper, bounds, fileContent),
        isGrpcRequest: isGrpcRequestInBruFile(docHelper, bounds),
    };
}

function mapToIndizes(
    docHelper: TextDocumentHelper,
    bounds: BruCodeBlockBounds[],
    fileContent: string,
): BruCodeBlockIndizes[] {
    return bounds.map(({ name, openingBracket, closingBracket }) => ({
        blockName: name as RequestFileBlockName,
        startIndex: docHelper.getOffsetForPosition(openingBracket) + 1,
        endIndex: closingBracket
            ? docHelper.getOffsetForPosition(closingBracket) + 1
            : fileContent.length,
        hasClosingBracket: closingBracket != undefined,
    }));
}
