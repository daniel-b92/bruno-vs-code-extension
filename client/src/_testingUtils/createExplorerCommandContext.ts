import { jest } from "@jest/globals";
import { join } from "path";
import { Uri, workspace } from "vscode";
import { CollectionFormat, CollectionItem } from "@global_shared";
import { createCollectionWithItems } from "@global_shared/_testingUtils";
import {
    BrunoTreeItem,
    FileSystemCacheSyncingHelper,
    TypedCollectionItemProvider,
} from "@shared";
import { BrunoTreeItemProvider } from "../treeView/internal/brunoTreeItemProvider";
import { ContextRootItemProvider } from "../treeView/internal/contextRoots/contextRootItemProvider";
import { ExplorerCommandContext } from "../treeView/internal/explorer/commands/interfaces";

/**
 * Creates the context of the collection explorer's commands for a Bru collection with the given items.
 * `getTreeItem` returns the tree item for a path relative to the directory.
 */
export function createExplorerCommandContext(
    directory: string,
    items: CollectionItem[],
) {
    jest.replaceProperty(workspace, "workspaceFolders", [
        { uri: Uri.file(directory), name: "workspace", index: 0 },
    ]);
    const { collection, itemProvider } = createCollectionWithItems<object>(
        items,
        CollectionFormat.Bru,
        [],
        directory,
    );
    const typedItemProvider = Object.assign(itemProvider, {
        getRegisteredItem: (_collection: unknown, path: string) =>
            collection.getStoredDataForPath(path),
        getRegisteredItemAndCollection: (path: string) => {
            const data = collection.getStoredDataForPath(path);
            return data && { collection, data };
        },
        subscribeToUpdates: () => {},
        subscribeToAdditionalContextRootChanges: () => {},
    }) as unknown as TypedCollectionItemProvider;
    const contextRootProvider = new ContextRootItemProvider(
        typedItemProvider,
        directory,
    );
    const treeDataProvider = new BrunoTreeItemProvider(
        directory,
        typedItemProvider,
        contextRootProvider,
    );
    const context: ExplorerCommandContext = {
        treeViewId: "brunoCollectionsView",
        itemProvider: typedItemProvider,
        cacheSyncingHelper: {
            waitForFileToBeRegisteredInCache: () => Promise.resolve(true),
        } as unknown as FileSystemCacheSyncingHelper,
        contextRootProvider,
        treeDataProvider,
    };
    const getTreeItem = (relativePath: string) =>
        treeDataProvider.getElementForPath(
            join(directory, relativePath),
        ) as BrunoTreeItem;

    return { context, getTreeItem };
}
