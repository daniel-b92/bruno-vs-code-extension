import { afterEach, describe, it, expect, jest } from "@jest/globals";
import { join } from "path";
import { workspace } from "vscode";
import {
    CollectionDirectory,
    CollectionFormat,
    FileChangeType,
    isPathEqualOrDescendant,
} from "@global_shared";
import {
    absolutePath,
    createCollectionWithItems,
} from "@global_shared/_testingUtils";
import {
    BrunoTreeItem,
    TypedCollection,
    TypedCollectionData,
    TypedCollectionItemProvider,
} from "@shared";
import { BrunoTreeItemProvider } from "./brunoTreeItemProvider";
import { ContextRootItemProvider } from "./contextRoots/contextRootItemProvider";
import { ContextRootTreeItem } from "./contextRoots/contextRootTreeItem";

describe("BrunoTreeItemProvider", () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe("getChildren", () => {
        it("shows the context roots after the collections", async () => {
            const { provider } = createProvider({
                collectionRoots: ["/ws/b-collection", "/ws/a-collection"],
                contextRoots: ["/ws/a-shared", "/other/z-shared"],
            });

            const items = await provider.getChildren();

            expect(items.map((item) => item.getPath())).toEqual([
                "/ws/a-collection",
                "/ws/b-collection",
                "/ws/a-shared",
                "/other/z-shared",
            ]);
        });

        it("delegates to the context root provider for the items of a context root", async () => {
            const { provider, contextRootProvider } = createProvider({
                collectionRoots: [],
                contextRoots: ["/ws/shared"],
            });
            const folder = new ContextRootTreeItem("/ws/shared/sub", false);
            const child = new ContextRootTreeItem("/ws/shared/sub/a.js", true);
            contextRootProvider.getChildren.mockResolvedValue([child]);

            expect(await provider.getChildren(folder)).toEqual([child]);
            expect(contextRootProvider.getChildren).toHaveBeenCalledWith(
                folder,
            );
        });

        it("returns no children for a file of a context root", async () => {
            const { provider, contextRootProvider } = createProvider({
                collectionRoots: [],
                contextRoots: [],
            });

            const children = await provider.getChildren(
                new ContextRootTreeItem("/ws/shared/a.js", true),
            );

            expect(children).toEqual([]);
            expect(contextRootProvider.getChildren).not.toHaveBeenCalled();
        });
    });

    describe("getParent", () => {
        it("delegates to the context root provider for the items of a context root", () => {
            const { provider, contextRootProvider } = createProvider({
                collectionRoots: [],
                contextRoots: [],
            });
            const parent = new ContextRootTreeItem("/ws/shared", false);
            contextRootProvider.getParent.mockReturnValue(parent);

            expect(
                provider.getParent(
                    new ContextRootTreeItem("/ws/shared/a.js", true),
                ),
            ).toBe(parent);
        });

        it("does not throw for items that are not located in a collection", () => {
            const { provider } = createProvider({
                collectionRoots: [],
                contextRoots: [],
            });

            expect(
                provider.getParent({
                    getPath: () => "/not/in/a/collection/a.js",
                } as BrunoTreeItem),
            ).toBeUndefined();
        });
    });

    describe("elements of collection items", () => {
        const root = absolutePath("ws", "collection");
        const folderPath = join(root, "folder");

        it("uses the same instance for the children, the parent and the lookup by path", async () => {
            const { provider, addFolder } = createProvider({
                collectionRoots: [root],
                contextRoots: [],
            });
            addFolder(folderPath, 1);
            addFolder(join(folderPath, "sub"), 1);

            const [rootElement] = await provider.getChildren();
            const [folder] = await provider.getChildren(rootElement);
            const [subFolder] = await provider.getChildren(folder);

            expect(provider.getParent(subFolder)).toBe(folder);
            expect(provider.getParent(folder)).toBe(rootElement);
            expect(provider.getElementForPath(folderPath)).toBe(folder);
        });

        it("keeps the instance of an element if its sequence changed", async () => {
            const { provider, addFolder, removeFolder, sendUpdate } =
                createProvider({
                    collectionRoots: [root],
                    contextRoots: [],
                });
            addFolder(folderPath, 1);
            const [rootElement] = await provider.getChildren();
            const [folder] = await provider.getChildren(rootElement);
            const changes: (BrunoTreeItem | undefined)[] = [];
            provider.onDidChangeTreeData((item) => changes.push(item));

            removeFolder(folderPath);
            const data = addFolder(folderPath, 2);
            sendUpdate(FileChangeType.Modified, data, {
                sequenceChanged: true,
            });

            expect(changes).toEqual([rootElement]);
            const children = await provider.getChildren(rootElement);
            expect(children[0]).toBe(folder);
            expect(folder.getSequence()).toBe(2);
            expect(folder.description).toBe("seq: 2");
        });

        it("removes the elements of a deleted folder and its descendants", async () => {
            const { provider, addFolder, removeFolder, sendUpdate } =
                createProvider({
                    collectionRoots: [root],
                    contextRoots: [],
                });
            const subFolderPath = join(folderPath, "sub");
            const siblingPath = `${folderPath}-sibling`;
            const data = addFolder(folderPath, 1);
            const subData = addFolder(subFolderPath, 1);
            addFolder(siblingPath, 2);
            const folder = provider.getElementForPath(folderPath);
            const subFolder = provider.getElementForPath(subFolderPath);
            const sibling = provider.getElementForPath(siblingPath);

            removeFolder(folderPath);
            sendUpdate(FileChangeType.Deleted, data);

            expect(provider.getElementForPath(folderPath)).toBeUndefined();
            expect(provider.getElementForPath(subFolderPath)).toBeUndefined();
            expect(provider.getElementForPath(siblingPath)).toBe(sibling);

            // Even the unchanged items get new elements, if they are registered again.
            addFolder(folderPath, 1, data);
            addFolder(subFolderPath, 1, subData);
            expect(provider.getElementForPath(folderPath)).not.toBe(folder);
            expect(provider.getElementForPath(subFolderPath)).not.toBe(
                subFolder,
            );
        });

        it("updates the description of a collection root if its item is replaced", async () => {
            const { provider, replaceRootItem } = createProvider({
                collectionRoots: [root],
                contextRoots: [],
            });
            const [rootElement] = await provider.getChildren();

            jest.spyOn(workspace, "getConfiguration").mockReturnValue({
                get: () => ({ [root]: "dev" }),
            } as unknown as ReturnType<typeof workspace.getConfiguration>);
            replaceRootItem(root);

            const [updated] = await provider.getChildren();
            expect(updated).toBe(rootElement);
            expect(updated.description).toBe("Selected environment: 'dev'");
        });

        it("discards all elements on a refresh", async () => {
            const { provider } = createProvider({
                collectionRoots: [root],
                contextRoots: [],
            });
            const [rootElement] = await provider.getChildren();

            await provider.refresh();

            const [refreshed] = await provider.getChildren();
            expect(refreshed).not.toBe(rootElement);
        });
    });

    describe("change events", () => {
        it("redraws the whole tree with new elements after a restart of the language server", async () => {
            const { provider, reloadListeners } = createProvider({
                collectionRoots: [absolutePath("ws", "collection")],
                contextRoots: [],
            });
            const [rootElement] = await provider.getChildren();
            const changes: (BrunoTreeItem | undefined)[] = [];
            provider.onDidChangeTreeData((item) => changes.push(item));

            reloadListeners.forEach((listener) => listener());

            expect(changes).toEqual([undefined]);
            const [redrawn] = await provider.getChildren();
            expect(redrawn).not.toBe(rootElement);
        });

        it("refreshes the root level when the context roots of a collection changed", () => {
            const { provider, additionalContextRootListeners } = createProvider(
                { collectionRoots: [], contextRoots: [] },
            );
            const changes: (BrunoTreeItem | undefined)[] = [];
            provider.onDidChangeTreeData((item) => changes.push(item));

            additionalContextRootListeners.forEach((listener) => listener());

            expect(changes).toEqual([undefined]);
        });

        it("forwards the changes of the context root provider", () => {
            const { provider, contextRootListeners } = createProvider({
                collectionRoots: [],
                contextRoots: [],
            });
            const changes: (BrunoTreeItem | undefined)[] = [];
            provider.onDidChangeTreeData((item) => changes.push(item));
            const changedItem = new ContextRootTreeItem("/ws/shared", false);

            contextRootListeners.forEach((listener) => listener(changedItem));

            expect(changes).toEqual([changedItem]);
        });
    });
});

function createProvider({
    collectionRoots,
    contextRoots,
}: {
    collectionRoots: string[];
    contextRoots: string[];
}) {
    const additionalContextRootListeners: (() => void)[] = [];
    const reloadListeners: (() => void)[] = [];
    const contextRootListeners: ((item?: BrunoTreeItem) => void)[] = [];

    const updateListeners: ((updates: unknown[]) => void)[] = [];

    const collections = collectionRoots.map(
        (rootDirectory) =>
            createCollectionWithItems<object>(
                [],
                CollectionFormat.Bru,
                [],
                rootDirectory,
            ).collection,
    );
    const getCollection = (path: string) =>
        collections.find((collection) =>
            isPathEqualOrDescendant(path, collection.getRootDirectory()),
        );
    const itemProvider = {
        subscribeToUpdates: (listener: (updates: unknown[]) => void) =>
            updateListeners.push(listener),
        subscribeToAdditionalContextRootChanges: (listener: () => void) =>
            additionalContextRootListeners.push(listener),
        subscribeToReload: (listener: () => void) =>
            reloadListeners.push(listener),
        ensureCacheIsLoaded: () => Promise.resolve(),
        getRegisteredCollections: () => collections,
        getAncestorCollectionForPath: getCollection,
        getRegisteredItem: (collection: TypedCollection, path: string) =>
            collection.getStoredDataForPath(path),
        refreshCache: () => {
            reloadListeners.forEach((listener) => listener());
            return Promise.resolve();
        },
    } as unknown as TypedCollectionItemProvider;
    const contextRootProvider = {
        onDidChange: (listener: (item?: BrunoTreeItem) => void) =>
            contextRootListeners.push(listener),
        getRootItems: jest.fn(() =>
            Promise.resolve(
                contextRoots.map(
                    (path) =>
                        new ContextRootTreeItem(path, false, {
                            description: path,
                            collectionNames: [],
                        }),
                ),
            ),
        ),
        getChildren: jest.fn<ContextRootItemProvider["getChildren"]>(),
        getParent: jest.fn<ContextRootItemProvider["getParent"]>(),
    };

    return {
        provider: new BrunoTreeItemProvider(
            "/ws",
            itemProvider,
            contextRootProvider as unknown as ContextRootItemProvider,
        ),
        contextRootProvider,
        additionalContextRootListeners,
        reloadListeners,
        contextRootListeners,
        /** Registers a folder, either with new data or with the given one. */
        addFolder(
            path: string,
            sequence: number,
            data = {
                item: new CollectionDirectory(path, undefined, sequence),
                additionalData: undefined,
            } as unknown as TypedCollectionData,
        ) {
            getCollection(path)!.addItem(data);
            return data;
        },
        removeFolder(path: string) {
            const collection = getCollection(path)!;
            collection.removeTestItemAndDescendants(
                collection.getStoredDataForPath(path)!.item,
            );
        },
        replaceRootItem(path: string) {
            getCollection(path)!.getStoredDataForPath(path)!.item =
                new CollectionDirectory(path);
        },
        sendUpdate(
            updateType: FileChangeType,
            data: TypedCollectionData,
            changedData?: { sequenceChanged: boolean },
        ) {
            const collection = getCollection(data.item.getPath());
            updateListeners.forEach((listener) =>
                listener([{ collection, data, updateType, changedData }]),
            );
        },
    };
}
