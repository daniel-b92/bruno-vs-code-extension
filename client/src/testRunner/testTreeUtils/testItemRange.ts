import {
    Position,
    Range,
    TestController,
    TestItem,
    TextDocument,
    workspace,
} from "vscode";
import {
    CollectionFormat,
    getRequestInfoLineIndex,
    normalizePath,
} from "@global_shared";
import { TypedCollectionItemProvider } from "@shared";
import { findTestItemInTree } from "./findTestItemInTree";

/*
 * VS Code only shows the test controls in an editor (e.g. the run icon in the gutter) for test items with a range.
 * The range is determined from the open document, so that it also follows changes that are not saved yet.
 */

/** Sets the range of the test item of a request, if its file is open. */
export function setRangeFromOpenDocument(
    testItem: TestItem,
    requestPath: string,
    format: CollectionFormat,
) {
    const document = workspace.textDocuments.find(
        ({ uri }) =>
            uri.scheme == "file" &&
            normalizePath(uri.fsPath) == normalizePath(requestPath),
    );

    if (document) {
        setRange(testItem, document, format);
    }
}

/** Updates the ranges of the request test items, whenever their files are opened or edited. */
export function keepTestItemRangesUpToDate(
    controller: TestController,
    collectionItemProvider: TypedCollectionItemProvider,
) {
    const updateRange = (document: TextDocument) => {
        if (document.uri.scheme != "file") {
            return;
        }

        const path = document.uri.fsPath;
        const collection =
            collectionItemProvider.getAncestorCollectionForPath(path);
        const testItem =
            collection && findTestItemInTree(controller, collection, path);

        // Items that can resolve children are directories. All other items of the tree are requests.
        if (testItem && !testItem.canResolveChildren) {
            setRange(testItem, document, collection.getFormat());
        }
    };

    return [
        workspace.onDidOpenTextDocument(updateRange),
        workspace.onDidChangeTextDocument(({ document }) =>
            updateRange(document),
        ),
    ];
}

function setRange(
    testItem: TestItem,
    document: TextDocument,
    format: CollectionFormat,
) {
    const line = getRequestInfoLineIndex(document.getText(), format);
    const position = line === undefined ? undefined : new Position(line, 0);

    testItem.range = position && new Range(position, position);
}
