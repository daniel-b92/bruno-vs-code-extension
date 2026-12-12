import {
    Block,
    BlockType,
    DictionaryBlockArrayField,
    DictionaryBlockSimpleField,
    getBlockType,
    isArrayBlockField,
    isBrunoFileType,
    isDictionaryBlockField,
    isDictionaryBlockSimpleField,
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
                getChildSymbols(content),
            ),
    );
}

function getChildSymbols(
    content: Block["content"],
): DocumentSymbol[] | undefined {
    if (!Array.isArray(content)) {
        return undefined;
    }

    const children: DocumentSymbol[] = [];
    for (const field of content) {
        if (isDictionaryBlockField(field) && field.key.trim()) {
            children.push(
                DocumentSymbol.create(
                    field.key,
                    undefined,
                    SymbolKind.Key,
                    Range.create(field.keyRange.start, getFieldEnd(field)),
                    field.keyRange,
                ),
            );
        } else if (isArrayBlockField(field) && field.entry) {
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

function getFieldEnd(
    field: DictionaryBlockSimpleField | DictionaryBlockArrayField,
): Position {
    if (isDictionaryBlockSimpleField(field)) {
        return field.valueRange.end;
    }

    const { start, end } = field.arrayRange;
    return end
        ? Position.create(end.line, end.character + 1)
        : (field.values.at(-1)?.range.end ?? start);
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
