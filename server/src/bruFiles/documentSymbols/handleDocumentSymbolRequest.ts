import {
    Block,
    BlockType,
    getBlockType,
    isArrayBlockField,
    isBrunoFileType,
    isDictionaryBlockField,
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
        ({ name, nameRange, contentRange, content }) =>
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
                getChildSymbols(name, content),
            ),
    );
}

function getChildSymbols(
    blockName: string,
    content: Block["content"],
): DocumentSymbol[] | undefined {
    if (!Array.isArray(content)) {
        return undefined;
    }

    const blockType = getBlockType(blockName);
    const children: DocumentSymbol[] = [];
    for (const field of content) {
        if (
            blockType === BlockType.Dictionary &&
            isDictionaryBlockField(field)
        ) {
            children.push(
                DocumentSymbol.create(
                    field.key,
                    undefined,
                    SymbolKind.Key,
                    field.keyRange,
                    field.keyRange,
                ),
            );
        } else if (
            blockType === BlockType.Array &&
            isArrayBlockField(field) &&
            field.entry
        ) {
            children.push(
                DocumentSymbol.create(
                    field.entry,
                    undefined,
                    SymbolKind.Key,
                    field.entryRange,
                    field.entryRange,
                ),
            );
        }
    }
    return children.length > 0 ? children : undefined;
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
