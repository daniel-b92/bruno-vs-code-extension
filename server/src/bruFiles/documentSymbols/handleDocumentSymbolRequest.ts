import {
    BlockType,
    getBlockType,
    isBrunoFileType,
    parseBruFile,
    TextDocumentHelper,
} from "@global_shared";
import {
    DocumentSymbol,
    Position,
    Range,
    SymbolKind,
} from "vscode-languageserver";
import { TypedCollection } from "../../shared";

export function handleDocumentSymbolRequest(
    documentHelper: TextDocumentHelper,
    filePath: string,
    collection: TypedCollection,
): DocumentSymbol[] {
    const itemType = collection
        .getStoredDataForPath(filePath)
        ?.item.getItemType();
    if (!itemType || !isBrunoFileType(itemType)) {
        return [];
    }

    return parseBruFile(documentHelper, itemType).blocks.map(
        ({ name, nameRange, contentRange }) =>
            DocumentSymbol.create(
                name,
                undefined,
                getSymbolKind(name),
                Range.create(
                    nameRange.start,
                    Position.create(
                        contentRange.end.line,
                        contentRange.end.character + 1,
                    ),
                ),
                nameRange,
            ),
    );
}

function getSymbolKind(blockName: string): SymbolKind {
    switch (getBlockType(blockName)) {
        case BlockType.Dictionary:
            return SymbolKind.Object;
        case BlockType.Array:
            return SymbolKind.Array;
        case BlockType.Code:
            return SymbolKind.Function;
        case BlockType.Json:
        case BlockType.PlainText:
            return SymbolKind.String;
    }
}
