import { describe, expect, it, jest } from "@jest/globals";
import { join } from "path";
import {
    BrunoFileType,
    CollectionDirectory,
    CollectionDto,
    CollectionFormat,
    CollectionItemDto,
    CollectionModelChange,
    CollectionModelMethod,
    CollectionModelSnapshot,
    FileChangeType,
    NonBrunoSpecificItemType,
    NotificationData,
} from "../..";
import { absolutePath } from "../../_testingUtils";
import { CollectionModelMirror } from "./collectionModelMirror";

const root = absolutePath("collection");
const folderPath = join(root, "folder");
const requestPath = join(folderPath, "request.bru");
const environmentPath = join(root, "environments", "Dev.bru");

const rootItem: CollectionItemDto = {
    path: root,
    itemType: NonBrunoSpecificItemType.Directory,
};
const folder: CollectionItemDto = {
    path: folderPath,
    itemType: NonBrunoSpecificItemType.Directory,
    sequence: 2,
    settingsFilePath: join(folderPath, "folder.bru"),
};
const request: CollectionItemDto = {
    path: requestPath,
    itemType: BrunoFileType.RequestFile,
    sequence: 1,
    tags: ["smoke"],
};
const environment: CollectionItemDto = {
    path: environmentPath,
    itemType: BrunoFileType.EnvironmentFile,
    extendedEnvironmentName: "Base",
};

describe("CollectionModelMirror", () => {
    it("builds the collections from the snapshot", async () => {
        const { mirror } = createMirror(
            createSnapshot(1, [rootItem, folder, request, environment], {
                additionalContextRoots: [absolutePath("shared")],
            }),
        );
        const onInitialLoad = jest.fn();
        mirror.subscribeToInitialCacheLoad(onInitialLoad);

        await mirror.ensureCacheIsLoaded();

        expect(onInitialLoad).toHaveBeenCalledTimes(1);
        expect(mirror.getUniqueAdditionalContextRoots()).toEqual([
            absolutePath("shared"),
        ]);
        const [collection] = mirror.getRegisteredCollections();
        expect(collection.getRootDirectory()).toBe(root);
        expect(collection.getAllStoredDataForCollection()).toHaveLength(4);
        const mirroredFolder = collection.getStoredDataForPath(folderPath)!
            .item as CollectionDirectory;
        expect(mirroredFolder.getSettingsFilePath()).toBe(
            join(folderPath, "folder.bru"),
        );
        expect(mirroredFolder.getSequence()).toBe(2);
        expect(collection.getEnvironmentsExtending("Base")).toEqual(["Dev"]);
        expect(
            mirror.getRegisteredItemAndCollection(requestPath)?.data.item,
        ).toEqual(expect.objectContaining({ path: requestPath }));
    });

    it("applies changed, added and deleted items and reports them", async () => {
        const { mirror, notifications, sendChanges } = createMirror(
            createSnapshot(1, [rootItem, folder, request]),
        );
        await mirror.ensureCacheIsLoaded();
        const appPath = join(root, "app.bru");

        sendChanges(2, [
            changedItem(
                FileChangeType.Modified,
                { ...request, sequence: 3 },
                { sequenceChanged: true, tagsChanged: false },
            ),
            changedItem(FileChangeType.Created, {
                path: appPath,
                itemType: BrunoFileType.AppFile,
                sequence: 4,
            }),
        ]);
        sendChanges(3, [changedItem(FileChangeType.Deleted, folder)]);

        expect(getPaths(mirror)).toEqual([root, appPath]);
        expect(notifications).toEqual([
            {
                path: requestPath,
                updateType: FileChangeType.Modified,
                changedData: {
                    sequenceChanged: true,
                    tagsChanged: false,
                    additionalDataChanged: false,
                },
            },
            { path: appPath, updateType: FileChangeType.Created },
            { path: folderPath, updateType: FileChangeType.Deleted },
        ]);
    });

    it("ignores changes that are already contained", async () => {
        const { mirror, notifications, sendChanges } = createMirror(
            createSnapshot(5, [rootItem]),
        );
        await mirror.ensureCacheIsLoaded();

        sendChanges(5, [changedItem(FileChangeType.Created, request)]);
        sendChanges(6, [changedItem(FileChangeType.Created, folder)]);
        sendChanges(6, [changedItem(FileChangeType.Created, request)]);

        expect(getPaths(mirror)).toEqual([root, folderPath]);
        expect(notifications).toHaveLength(1);
    });

    it("applies the newer changes that arrive before the snapshot", async () => {
        const { mirror, sendRequest, sendChanges } = createMirror();
        const response = Promise.withResolvers<CollectionModelSnapshot>();
        sendRequest.mockReturnValueOnce(response.promise);
        const loading = mirror.ensureCacheIsLoaded();

        sendChanges(1, [changedItem(FileChangeType.Created, request)]);
        sendChanges(2, [changedItem(FileChangeType.Created, folder)]);
        response.resolve(createSnapshot(1, [rootItem]));
        await loading;

        expect(getPaths(mirror)).toEqual([root, folderPath]);
    });

    it("removes collections and updates their context roots", async () => {
        const { mirror, notifications, sendChanges } = createMirror(
            createSnapshot(1, [rootItem]),
        );
        await mirror.ensureCacheIsLoaded();
        const onContextRootsChanged = jest.fn();
        mirror.subscribeToAdditionalContextRootChanges(onContextRootsChanged);

        sendChanges(2, [
            {
                kind: "contextRootsChanged",
                rootDirectory: root,
                additionalContextRoots: [absolutePath("shared")],
            },
        ]);
        expect(mirror.getUniqueAdditionalContextRoots()).toEqual([
            absolutePath("shared"),
        ]);
        expect(onContextRootsChanged).toHaveBeenCalledTimes(1);

        sendChanges(3, [{ kind: "collectionRemoved", rootDirectory: root }]);
        expect(mirror.getRegisteredCollections()).toEqual([]);
        expect(notifications).toEqual([
            { path: root, updateType: FileChangeType.Deleted },
        ]);
    });

    it("replaces the collections on a refresh", async () => {
        const { mirror, sendRequest } = createMirror(
            createSnapshot(1, [rootItem, request]),
        );
        await mirror.ensureCacheIsLoaded();
        sendRequest.mockResolvedValueOnce(
            createSnapshot(1, [rootItem, folder]),
        );

        await mirror.refreshCache();

        expect(sendRequest).toHaveBeenLastCalledWith(
            CollectionModelMethod.Refresh,
        );
        expect(getPaths(mirror)).toEqual([root, folderPath]);
    });

    it("notifies the subscribers about the reload after a refresh", async () => {
        const { mirror, sendRequest } = createMirror(
            createSnapshot(1, [rootItem, request]),
        );
        await mirror.ensureCacheIsLoaded();
        const onReload = jest.fn(() => getPaths(mirror));
        mirror.subscribeToReload(onReload);
        sendRequest.mockResolvedValueOnce(
            createSnapshot(1, [rootItem, folder]),
        );

        await mirror.refreshCache();

        expect(onReload).toHaveBeenCalledTimes(1);
        // The new collections are already available for the subscribers.
        expect(onReload).toHaveReturnedWith([root, folderPath]);
    });

    it("does not notify the subscribers about a reload if a refresh fails", async () => {
        const { mirror, sendRequest } = createMirror(
            createSnapshot(1, [rootItem, request]),
        );
        await mirror.ensureCacheIsLoaded();
        const onReload = jest.fn();
        mirror.subscribeToReload(onReload);
        sendRequest.mockRejectedValueOnce(new Error("Client is not running"));

        await mirror.refreshCache();

        expect(onReload).not.toHaveBeenCalled();
    });

    it("keeps the collections if a refresh fails", async () => {
        const { mirror, sendRequest } = createMirror(
            createSnapshot(1, [rootItem, request]),
        );
        await mirror.ensureCacheIsLoaded();
        sendRequest.mockRejectedValueOnce(new Error("Client is not running"));

        await mirror.refreshCache();

        expect(getPaths(mirror)).toEqual([root, requestPath]);
    });

    it("lets a failed load be retried", async () => {
        const { mirror, sendRequest } = createMirror(
            createSnapshot(1, [rootItem]),
        );
        sendRequest.mockRejectedValueOnce(new Error("Client is not running"));

        await expect(mirror.ensureCacheIsLoaded()).rejects.toThrow(
            "Client is not running",
        );
        await mirror.ensureCacheIsLoaded();

        expect(mirror.getRegisteredCollections()).toHaveLength(1);
    });

    it("notifies the subscribers about the reload if a refresh retries a failed initial load", async () => {
        const { mirror, sendRequest } = createMirror(
            createSnapshot(1, [rootItem]),
        );
        sendRequest.mockRejectedValueOnce(new Error("Client is not running"));
        await expect(mirror.ensureCacheIsLoaded()).rejects.toThrow(
            "Client is not running",
        );
        const onReload = jest.fn(() => getPaths(mirror));
        mirror.subscribeToReload(onReload);

        await mirror.refreshCache();

        expect(sendRequest).toHaveBeenLastCalledWith(
            CollectionModelMethod.EnsureLoaded,
        );
        expect(onReload).toHaveBeenCalledTimes(1);
        expect(onReload).toHaveReturnedWith([root]);
    });

    it("waits for the revision of synced paths", async () => {
        const { mirror, sendRequest, sendChanges } = createMirror(
            createSnapshot(1, [rootItem]),
        );
        await mirror.ensureCacheIsLoaded();
        sendRequest.mockResolvedValueOnce({ revision: 2 });
        let isSynced = false;

        const syncing = mirror.syncPaths([requestPath]).then(() => {
            isSynced = true;
        });
        await new Promise((resolve) => setImmediate(resolve));
        expect(isSynced).toBe(false);

        sendChanges(2, [changedItem(FileChangeType.Created, request)]);
        await syncing;
        expect(sendRequest).toHaveBeenLastCalledWith(
            CollectionModelMethod.SyncPaths,
            { paths: [requestPath] },
        );
    });

    describe("restart of the language server", () => {
        it("does nothing for the first start of the server", async () => {
            const { mirror, sendRequest } = createMirror();

            await mirror.handleServerRunning();

            expect(sendRequest).not.toHaveBeenCalled();
        });

        it("does not load the collections, if they have not been needed yet", async () => {
            const { mirror, sendRequest } = createMirror();

            mirror.handleServerStopped();
            await mirror.handleServerRunning();

            expect(sendRequest).not.toHaveBeenCalled();
        });

        it("replaces the collections with the ones of the new server, which starts with its own revisions", async () => {
            const { mirror, sendRequest, sendChanges } = createMirror(
                createSnapshot(7, [rootItem, request]),
            );
            await mirror.ensureCacheIsLoaded();
            const onReload = jest.fn();
            mirror.subscribeToReload(onReload);
            sendRequest.mockResolvedValueOnce(createSnapshot(0, [rootItem]));

            mirror.handleServerStopped();
            // The last known state is kept in the meantime.
            expect(getPaths(mirror)).toEqual([root, requestPath]);
            await mirror.handleServerRunning();
            sendChanges(1, [changedItem(FileChangeType.Created, folder)]);

            expect(onReload).toHaveBeenCalledTimes(1);
            expect(getPaths(mirror)).toEqual([root, folderPath]);
        });

        it("discards a snapshot of the stopped server", async () => {
            const { mirror, sendRequest } = createMirror();
            const response = Promise.withResolvers<CollectionModelSnapshot>();
            sendRequest.mockReturnValueOnce(response.promise);
            const loading = mirror.ensureCacheIsLoaded();

            mirror.handleServerStopped();
            response.resolve(createSnapshot(1, [rootItem]));

            await expect(loading).rejects.toThrow();
            expect(mirror.getRegisteredCollections()).toEqual([]);
        });
    });
});

function createMirror(snapshot = createSnapshot(0, [rootItem])) {
    const sendRequest = jest.fn<
        (method: CollectionModelMethod, params?: object) => Promise<unknown>
    >(() => Promise.resolve(snapshot));
    const mirror = new CollectionModelMirror({
        workspaceFolders: [absolutePath()],
        sendRequest: <R>(method: CollectionModelMethod, params?: object) =>
            (params === undefined
                ? sendRequest(method)
                : sendRequest(method, params)) as Promise<R>,
    });
    const notifications: {
        path: string;
        updateType: FileChangeType;
        changedData?: unknown;
    }[] = [];
    mirror.subscribeToUpdates((batch: NotificationData<undefined>[]) =>
        batch.forEach((notification) =>
            notifications.push({
                path: notification.data.item.getPath(),
                updateType: notification.updateType,
                ...(notification.updateType == FileChangeType.Modified
                    ? { changedData: notification.changedData }
                    : {}),
            }),
        ),
    );

    return {
        mirror,
        sendRequest,
        notifications,
        sendChanges: (revision: number, changes: CollectionModelChange[]) =>
            mirror.handleDidChange({ revision, changes }),
    };
}

function createSnapshot(
    revision: number,
    items: CollectionItemDto[],
    collection: Partial<CollectionDto> = {},
): CollectionModelSnapshot {
    return {
        revision,
        collections: [
            {
                rootDirectory: root,
                format: CollectionFormat.Bru,
                additionalContextRoots: [],
                items,
                ...collection,
            },
        ],
    };
}

function changedItem(
    updateType: FileChangeType,
    item: CollectionItemDto,
    changedData?: { sequenceChanged: boolean; tagsChanged: boolean },
): CollectionModelChange {
    return {
        kind: "itemChanged",
        collectionRoot: root,
        updateType,
        item,
        changedData,
    };
}

function getPaths(mirror: CollectionModelMirror) {
    return mirror
        .getRegisteredCollections()[0]
        .getAllStoredDataForCollection()
        .map(({ item }) => item.getPath());
}
