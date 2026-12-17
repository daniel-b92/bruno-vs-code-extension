import { basename, dirname } from "path";
import * as vscode from "vscode";
import {
    normalizePath,
    FileChangeType,
    CollectionItem,
    isCollectionRootFile,
    isPathEqualOrDescendant,
} from "@global_shared";
import {
    TypedCollectionItemProvider,
    OutputChannelLogger,
    TypedCollection,
    TypedCollectionData,
    BrunoTreeItem,
    createBrunoTreeItem,
} from "@shared";
import { ContextRootItemProvider } from "./contextRoots/contextRootItemProvider";
import { ContextRootTreeItem } from "./contextRoots/contextRootTreeItem";
import { sortTreeItems } from "./sortTreeItems";

export class BrunoTreeItemProvider implements vscode.TreeDataProvider<BrunoTreeItem> {
    constructor(
        private workspaceRoot: string,
        private itemProvider: TypedCollectionItemProvider,
        private contextRootProvider: ContextRootItemProvider,
        private logger?: OutputChannelLogger,
    ) {
        contextRootProvider.onDidChange((item) =>
            this._onDidChangeTreeData.fire(item),
        );
        // Added or deleted collections already cause a refresh of the root level via the subscription below.
        itemProvider.subscribeToAdditionalContextRootChanges(() =>
            this._onDidChangeTreeData.fire(undefined),
        );
        itemProvider.subscribeToReloadAfterServerRestart(() =>
            this.redrawFromScratch(),
        );

        itemProvider.subscribeToUpdates((updates) => {
            const relevantUpdates = updates.filter(
                (update) =>
                    update.updateType == FileChangeType.Deleted ||
                    update.updateType == FileChangeType.Created ||
                    (update.updateType == FileChangeType.Modified &&
                        (update.changedData?.sequenceChanged ||
                            update.changedData?.tagsChanged)),
            );
            if (relevantUpdates.length == 0) {
                return;
            }

            for (const { updateType, data } of relevantUpdates) {
                if (updateType == FileChangeType.Deleted) {
                    this.removeElements(data.item.getPath());
                }
            }

            this.logger?.debug(
                `${this.commonIdentifierForLogging} Collection tree view refresh due to events for ${relevantUpdates.length} items.`,
            );

            const allParents = relevantUpdates.map(
                ({ collection, data: { item } }) => ({
                    collection,
                    data: itemProvider.getRegisteredItem(
                        collection,
                        dirname(item.getPath()),
                    ),
                }),
            );

            if (allParents.some(({ data }) => data == undefined)) {
                this.logger?.debug(
                    `${this.commonIdentifierForLogging} Triggering tree view refresh at root level because some items do not have registered parents.`,
                );

                this._onDidChangeTreeData.fire(undefined);
                return;
            }

            const distinctParentItems = (
                allParents as {
                    collection: TypedCollection;
                    data: TypedCollectionData;
                }[]
            ).reduce(
                (prev, curr) => {
                    const {
                        collection: currentCollection,
                        data: { item: currentItem },
                    } = curr;
                    const collectionRoot = currentCollection.getRootDirectory();

                    const ancestorAlreadyAdded = prev.some(
                        ({ collection: c, data: { item: i } }) =>
                            c.isRootDirectory(collectionRoot) &&
                            normalizePath(currentItem.getPath()).startsWith(
                                normalizePath(i.getPath()),
                            ),
                    );

                    return ancestorAlreadyAdded ? prev : prev.concat(curr);
                },
                [] as {
                    collection: TypedCollection;
                    data: TypedCollectionData;
                }[],
            );

            if (relevantUpdates.length > 1) {
                this.logger?.debug(
                    `${this.commonIdentifierForLogging} Triggering a tree view refresh for each of ${distinctParentItems.length} distinct parent items.`,
                );
            }

            for (const { collection, data } of distinctParentItems) {
                this._onDidChangeTreeData.fire(
                    this.getElement(collection, data),
                );
            }
        });
    }

    private commonIdentifierForLogging = "[TreeItemProvider]";

    /**
     * The elements of the collection items by their normalized paths, together with the item that they currently show.
     * VS Code identifies the elements by their instances (e.g. for `reveal`), so there is exactly one instance per path.
     */
    private elements = new Map<
        string,
        { element: BrunoTreeItem; item: CollectionItem }
    >();

    getTreeItem(element: BrunoTreeItem): vscode.TreeItem {
        return element as unknown as vscode.TreeItem;
    }

    getParent(element: BrunoTreeItem) {
        if (element instanceof ContextRootTreeItem) {
            return this.contextRootProvider.getParent(element);
        }

        const collection = this.itemProvider.getAncestorCollectionForPath(
            element.getPath(),
        );

        if (!collection) {
            return undefined;
        }

        const registeredParent = this.itemProvider.getRegisteredItem(
            collection,
            dirname(element.getPath()),
        );

        return registeredParent
            ? this.getElement(collection, registeredParent)
            : undefined;
    }

    /** Returns the element for the item of a collection with the given path, if there is one. */
    public getElementForPath(path: string) {
        const collection = this.itemProvider.getAncestorCollectionForPath(path);
        const data = collection?.getStoredDataForPath(path);

        return collection && data
            ? this.getElement(collection, data)
            : undefined;
    }

    /**
     * Updates what the element of a collection root displays and refreshes it.
     * This is needed for changes that the cache does not report, since they do not happen in the file system (e.g. of the selected environment).
     */
    public updateCollectionRootElement(collectionRoot: string) {
        const collection =
            this.itemProvider.getAncestorCollectionForPath(collectionRoot);
        const data = collection?.getStoredDataForPath(collectionRoot);

        if (
            !collection ||
            !data ||
            !collection.isRootDirectory(collectionRoot)
        ) {
            this.logger?.warn(
                `${this.commonIdentifierForLogging} Updating collection root element '${collectionRoot}' failed because no matching registered collection was found.`,
            );
            return;
        }

        const element = this.getElement(collection, data);
        element.tryUpdateFrom(createElement(collection, data.item));
        this._onDidChangeTreeData.fire(element);
    }

    public refresh() {
        this.logger?.info(
            `${this.commonIdentifierForLogging} Triggering full cache refresh and afterwards a refresh of the collection explorer tree.`,
        );

        return new Promise<void>((resolve) => {
            this.itemProvider.refreshCache().then(() => {
                this.redrawFromScratch();
                resolve();
            });
        });
    }

    async getChildren(element?: BrunoTreeItem): Promise<BrunoTreeItem[]> {
        if (!this.workspaceRoot) {
            vscode.window.showInformationMessage(
                "No Bruno test data found in empty workspace",
            );
            return [];
        }

        await this.itemProvider.ensureCacheIsLoaded();

        if (!element) {
            this.logger?.debug(
                `${this.commonIdentifierForLogging} Fetching root items for collection explorer tree.`,
            );

            const collectionRoots = this.itemProvider
                .getRegisteredCollections()
                .map((collection) =>
                    this.getElement(
                        collection,
                        collection.getStoredDataForPath(
                            collection.getRootDirectory(),
                        ) as TypedCollectionData,
                    ),
                )
                .sort((a, b) =>
                    (a.label as string) > (b.label as string) ? 1 : -1,
                );

            // The context roots are shown after the collections.
            return [
                ...collectionRoots,
                ...(await this.contextRootProvider.getRootItems()),
            ];
        } else if (element instanceof ContextRootTreeItem) {
            return element.isFile
                ? []
                : await this.contextRootProvider.getChildren(element);
        } else {
            const collection = this.itemProvider.getAncestorCollectionForPath(
                element.getPath(),
            );

            if (!collection) {
                this.logger?.debug(
                    `${this.commonIdentifierForLogging} Could not determine collection for tree item ${element.getPath()}. Returning an empty list for the requested child items.`,
                );
                return [];
            }

            this.logger?.debug(
                `${this.commonIdentifierForLogging} Fetching child explorer tree items for item '${element.getPath()}' for collection '${basename(
                    collection.getRootDirectory(),
                )}' collection.`,
            );

            return sortTreeItems(
                collection
                    .getAllStoredDataForCollection()
                    .filter(
                        ({ item: registeredItem }) =>
                            normalizePath(dirname(registeredItem.getPath())) ==
                            normalizePath(element.getPath()),
                    )
                    .map((data) => this.getElement(collection, data)),
            );
        }
    }

    private redrawFromScratch() {
        this.elements.clear();
        this._onDidChangeTreeData.fire(undefined);
    }

    private getElement(
        collection: TypedCollection,
        { item }: TypedCollectionData,
    ) {
        const key = normalizePath(item.getPath());
        const existing = this.elements.get(key);

        // The cache replaces the item whenever it changes.
        if (existing?.item === item) {
            return existing.element;
        }

        const created = createElement(collection, item);
        const element = existing?.element.tryUpdateFrom(created)
            ? existing.element
            : created;

        this.elements.set(key, { element, item });
        return element;
    }

    /** Removes the elements for the given path and everything below it. */
    private removeElements(path: string) {
        for (const key of this.elements.keys()) {
            if (isPathEqualOrDescendant(key, path)) {
                this.elements.delete(key);
            }
        }
    }

    private _onDidChangeTreeData: vscode.EventEmitter<
        BrunoTreeItem | undefined
    > = new vscode.EventEmitter<BrunoTreeItem>();
    readonly onDidChangeTreeData: vscode.Event<BrunoTreeItem | undefined> =
        this._onDidChangeTreeData.event;
}

function createElement(collection: TypedCollection, item: CollectionItem) {
    return createBrunoTreeItem(
        item,
        collection.isRootDirectory(item.getPath()),
        isCollectionRootFile(
            item,
            collection.getRootDirectory(),
            collection.getFormat(),
        ),
    );
}
