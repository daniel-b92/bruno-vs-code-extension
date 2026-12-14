import { jest } from "@jest/globals";
import { join } from "path";
import { Uri, workspace } from "vscode";
import {
    CollectionFormat,
    CollectionItem,
    isCollectionItemWithSequence,
} from "@global_shared";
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
    collection.getAllStoredDataForCollection().forEach((data) => {
        const { item } = data;
        data.additionalData = {
            treeItem: new BrunoTreeItem(
                item.getPath(),
                item.isFile(),
                false,
                isCollectionItemWithSequence(item)
                    ? item.getSequence()
                    : undefined,
            ),
        };
    });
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
    const context: ExplorerCommandContext = {
        treeViewId: "brunoCollectionsView",
        itemProvider: typedItemProvider,
        cacheSyncingHelper: {
            waitForFileToBeRegisteredInCache: () => Promise.resolve(true),
        } as unknown as FileSystemCacheSyncingHelper,
        contextRootProvider: new ContextRootItemProvider(
            typedItemProvider,
            directory,
        ),
        treeDataProvider: {} as BrunoTreeItemProvider,
    };
    const getTreeItem = (relativePath: string) =>
        collection.getStoredDataForPath(join(directory, relativePath))
            ?.additionalData.treeItem as BrunoTreeItem;

    return { context, getTreeItem };
}
