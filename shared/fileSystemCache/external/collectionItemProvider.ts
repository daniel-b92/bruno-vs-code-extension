import { CollectionRegistry } from "../internal/collectionRegistry";
import {
    BaseCollectionModel,
    BaseCollectionModelOptions,
} from "../internal/baseCollectionModel";
import { registerMissingCollectionsAndTheirItems } from "../internal/registerMissingCollectionsAndTheirItems";
import {
    normalizePath,
    CollectionWatcher,
    AdditionalCollectionDataProvider,
    NotificationData,
    ReadyOnlyCollection,
    ConflictingCollectionRootFiles,
    ReadonlyBrunoWorkspace,
    FileChangeType,
    isPathEqualOrDescendant,
} from "../..";
import { Evt } from "evt";
import { readdir, stat } from "fs/promises";
import { BrunoWorkspaceRegistry } from "../internal/brunoWorkspaces/brunoWorkspaceRegistry";
import { BrunoWorkspaceFileChangeHandler } from "../internal/brunoWorkspaces/brunoWorkspaceFileChangeHandler";
import { CollectionFileChangeHandler } from "../internal/collectionFileChangeHandler";
import { NotificationBatcher } from "../internal/notificationBatcher";
import { collectionItemProviderLogPrefix } from "../internal/collectionItemProviderLogPrefix";
import { getFileSystemDataPath } from "../internal/fileSystemDataUtils";

export interface CollectionItemProviderOptions<
    T,
> extends BaseCollectionModelOptions {
    collectionWatcher: CollectionWatcher;
    additionalDataProvider: AdditionalCollectionDataProvider<T>;
    filePathsToIgnore: RegExp[];
    onConflictingCollectionRootFiles?: (
        conflicts: ConflictingCollectionRootFiles[],
    ) => void;
}

export class CollectionItemProvider<T> extends BaseCollectionModel<T> {
    constructor(private readonly options: CollectionItemProviderOptions<T>) {
        super(options);
        const { collectionWatcher } = options;

        this.collectionRegistry = new CollectionRegistry(collectionWatcher);
        this.brunoWorkspaceRegistry = new BrunoWorkspaceRegistry(
            collectionWatcher,
        );
        this.notificationBatcher = new NotificationBatcher<T>((batch) => {
            options.logger?.debug(
                `${collectionItemProviderLogPrefix} Firing event for a batch of ${batch.length} updated items.`,
            );
            this.itemUpdateEmitter.post(batch);
        });

        this.brunoWorkspaceFileChangeHandler =
            new BrunoWorkspaceFileChangeHandler<T>({
                brunoWorkspaceRegistry: this.brunoWorkspaceRegistry,
                collectionRegistry: this.collectionRegistry,
                logger: options.logger,
            });
        this.collectionFileChangeHandler = new CollectionFileChangeHandler<T>({
            collectionRegistry: this.collectionRegistry,
            additionalDataProvider: options.additionalDataProvider,
            filePathsToIgnore: options.filePathsToIgnore,
            notificationBatcher: this.notificationBatcher,
            onAdditionalContextRootsChanged: (collection) =>
                this.additionalContextRootsEmitter.post(collection),
            logger: options.logger,
        });

        collectionWatcher.subscribeToUpdates(({ path, changeType }) =>
            this.handleFileSystemChange(path, changeType),
        );
    }

    private collectionRegistry: CollectionRegistry<T>;
    private brunoWorkspaceRegistry: BrunoWorkspaceRegistry;
    private brunoWorkspaceFileChangeHandler: BrunoWorkspaceFileChangeHandler<T>;
    private collectionFileChangeHandler: CollectionFileChangeHandler<T>;
    private notificationBatcher: NotificationBatcher<T>;

    public subscribeToUpdatesWithOwnContext(
        callback: (e: NotificationData<T>[]) => void,
    ) {
        const context = Evt.newCtx();
        this.itemUpdateEmitter.attach(context, callback);
        return context;
    }

    public getRegisteredCollections() {
        return this.collectionRegistry.getRegisteredCollections() as ReadyOnlyCollection<T>[];
    }

    /** The Bruno workspaces (folders with a `workspace.yml`) that were found within the VS Code workspace folders. */
    public getBrunoWorkspaces() {
        return this.brunoWorkspaceRegistry.getRegisteredBrunoWorkspaces() as ReadonlyBrunoWorkspace[];
    }

    public getAncestorCollectionForPath(itemPath: string) {
        return this.collectionRegistry.getAncestorCollectionForPath(
            itemPath,
        ) as ReadyOnlyCollection<T> | undefined;
    }

    public getAdditionalContextRootContainingItem(itemPath: string) {
        for (const collection of this.getRegisteredCollections()) {
            const matchingContextRoot = findContextRootContainingItem(
                collection,
                itemPath,
            );

            if (matchingContextRoot !== undefined) {
                return { collection, matchingContextRoot };
            }
        }

        return undefined;
    }

    /** Unlike `getAdditionalContextRootContainingItem`, this returns all matching collections, as a context root can be shared by multiple collections. */
    public getCollectionsWithAdditionalContextRootContainingItem(
        itemPath: string,
    ) {
        return this.getRegisteredCollections().filter(
            (collection) =>
                findContextRootContainingItem(collection, itemPath) !==
                undefined,
        );
    }

    /**
     * Reloads the whole cache. If the cache has not been loaded yet, this counts as the initial cache load.
     */
    public async refreshCache() {
        if (!this.initialCacheLoad) {
            return this.ensureCacheIsLoaded();
        }

        // Avoids two interleaving file system scans.
        await this.initialCacheLoad;
        await this.loadCache();
    }

    /**
     * Applies the current state of the given files and folders to the cache, without waiting for the file watcher.
     * For folders, this includes their descendants. The resulting notifications are still sent in a batch.
     */
    public async syncPaths(paths: string[]) {
        for (const path of paths) {
            await this.syncPath(path);
        }
    }

    /** Sends the notifications about updated items that are still waiting to be sent in a batch. */
    public flushPendingNotifications() {
        this.notificationBatcher.flush();
    }

    public override dispose() {
        this.notificationBatcher.dispose();
        this.collectionRegistry.dispose();
        this.brunoWorkspaceRegistry.dispose();
        super.dispose();
    }

    private async handleFileSystemChange(
        path: string,
        changeType: FileChangeType,
    ) {
        // The files of a Bruno workspace can additionally belong to a collection (if the workspace folder is a collection root), so both handlers are called.
        await this.brunoWorkspaceFileChangeHandler.handleFileChange(
            path,
            changeType,
        );
        await this.collectionFileChangeHandler.handleFileChange(
            path,
            changeType,
        );
    }

    private async syncPath(path: string) {
        const stats = await stat(path).catch(() => undefined);

        if (!stats) {
            // The descendants of a deleted folder are removed together with it.
            await this.handleFileSystemChange(path, FileChangeType.Deleted);
            return;
        }

        await this.syncExistingPath(path);

        if (stats.isDirectory()) {
            await this.syncDescendants(path);
        }
    }

    private async syncExistingPath(path: string) {
        await this.handleFileSystemChange(
            path,
            this.getRegisteredItemAndCollection(path)
                ? FileChangeType.Modified
                : FileChangeType.Created,
        );
    }

    private async syncDescendants(directory: string) {
        const existing = (
            await readdir(directory, {
                recursive: true,
                withFileTypes: true,
            }).catch(() => [])
        ).map(getFileSystemDataPath);
        const existingNormalized = new Set(
            existing.map((path) => normalizePath(path)),
        );

        const removed = (
            this.getAncestorCollectionForPath(
                directory,
            )?.getAllStoredDataForCollection() ?? []
        )
            .map(({ item }) => item.getPath())
            .filter(
                (path) =>
                    isPathEqualOrDescendant(path, directory) &&
                    normalizePath(path) != normalizePath(directory) &&
                    !existingNormalized.has(normalizePath(path)),
            );

        // Parent folders are sorted before their descendants.
        for (const path of removed.sort()) {
            await this.handleFileSystemChange(path, FileChangeType.Deleted);
        }

        for (const path of existing.sort()) {
            await this.syncExistingPath(path);
        }
    }

    protected async loadCache() {
        const startTime = performance.now();

        this.collectionRegistry
            .getRegisteredCollections()
            .forEach((collection) => {
                this.collectionRegistry.unregisterCollection(
                    collection.getRootDirectory(),
                );
            });

        this.brunoWorkspaceRegistry
            .getRegisteredBrunoWorkspaces()
            .forEach((workspace) => {
                this.brunoWorkspaceRegistry.unregisterBrunoWorkspace(
                    workspace.getRootDirectory(),
                );
            });

        await registerMissingCollectionsAndTheirItems(
            this.collectionRegistry,
            this.brunoWorkspaceRegistry,
            this.options.workspaceFolders,
            this.options.filePathsToIgnore,
            this.options.additionalDataProvider,
            this.collectionFileChangeHandler,
            this.brunoWorkspaceFileChangeHandler,
            this.options.logger,
            this.options.onConflictingCollectionRootFiles,
        );

        const endTime = performance.now();
        this.options.logger?.info(
            `${collectionItemProviderLogPrefix} Cache refresh duration: ${Math.round(
                endTime - startTime,
            )} ms`,
        );
    }
}

function findContextRootContainingItem(
    collection: ReadyOnlyCollection<unknown>,
    itemPath: string,
) {
    return collection
        .getAdditionalContextRoots()
        .find((root) =>
            normalizePath(itemPath).startsWith(normalizePath(root)),
        );
}
