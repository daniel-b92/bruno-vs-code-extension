import { CollectionRegistry } from "../internal/collectionRegistry";
import { registerMissingCollectionsAndTheirItems } from "../internal/registerMissingCollectionsAndTheirItems";
import {
    normalizePath,
    CollectionWatcher,
    Logger,
    AdditionalCollectionDataProvider,
    NotificationData,
    ReadyOnlyCollection,
    ConflictingCollectionRootFiles,
    isFileRelevantForCollections,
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

export interface CollectionItemProviderOptions<T> {
    collectionWatcher: CollectionWatcher;
    workspaceFolders: string[];
    additionalDataProvider: AdditionalCollectionDataProvider<T>;
    filePathsToIgnore: RegExp[];
    /** Posted before the cache is reloaded, but not for the initial cache load. */
    cacheRefreshNotifier?: Evt<void>;
    logger?: Logger;
    onConflictingCollectionRootFiles?: (
        conflicts: ConflictingCollectionRootFiles[],
    ) => void;
    /** Wraps the initial cache load, e.g. to show its progress. */
    runInitialCacheLoad?: (load: () => Promise<void>) => Promise<void>;
}

export class CollectionItemProvider<T> {
    constructor(private readonly options: CollectionItemProviderOptions<T>) {
        const { collectionWatcher } = options;

        this.collectionRegistry = new CollectionRegistry(collectionWatcher);
        this.brunoWorkspaceRegistry = new BrunoWorkspaceRegistry(
            collectionWatcher,
        );
        this.itemUpdateEmitter = Evt.create<NotificationData<T>[]>();
        this.initialCacheLoadEmitter = Evt.create<void>();
        this.additionalContextRootsEmitter =
            Evt.create<ReadyOnlyCollection<T>>();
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
    private itemUpdateEmitter: Evt<NotificationData<T>[]>;
    private itemUpdateEmitterContext = Evt.newCtx();
    private initialCacheLoadEmitter: Evt<void>;
    private additionalContextRootsEmitter: Evt<ReadyOnlyCollection<T>>;
    private brunoWorkspaceFileChangeHandler: BrunoWorkspaceFileChangeHandler<T>;
    private collectionFileChangeHandler: CollectionFileChangeHandler<T>;
    private initialCacheLoad: Promise<void> | undefined = undefined;
    private hasInitialCacheLoadFinished = false;
    private notificationBatcher: NotificationBatcher<T>;

    public subscribeToUpdates(callback: (e: NotificationData<T>[]) => void) {
        this.itemUpdateEmitter.attach(this.itemUpdateEmitterContext, callback);
    }

    public subscribeToUpdatesWithOwnContext(
        callback: (e: NotificationData<T>[]) => void,
    ) {
        const context = Evt.newCtx();
        this.itemUpdateEmitter.attach(context, callback);
        return context;
    }

    /**
     * The callback is called once, as soon as the initial cache load has finished (immediately, if that already happened).
     * Subscribing does not trigger the initial cache load.
     */
    public subscribeToInitialCacheLoad(callback: () => void) {
        if (this.hasInitialCacheLoadFinished) {
            callback();
            return;
        }

        this.initialCacheLoadEmitter.attachOnce(
            this.itemUpdateEmitterContext,
            callback,
        );
    }

    /**
     * The callback is called whenever the additional context roots of an already registered collection change (e.g. due to an edit of the collection root file).
     * Other changes of the registered collections (e.g. a new collection) are only reported via `subscribeToUpdates`.
     */
    public subscribeToAdditionalContextRootChanges(
        callback: (collection: ReadyOnlyCollection<T>) => void,
    ) {
        this.additionalContextRootsEmitter.attach(
            this.itemUpdateEmitterContext,
            callback,
        );
    }

    /**
     * Whether opening or editing the given file requires the cache to be loaded.
     */
    public isFileRelevantForCollections(filePath: string) {
        return isFileRelevantForCollections(
            filePath,
            this.options.workspaceFolders,
        );
    }

    public getRegisteredCollections() {
        return this.collectionRegistry.getRegisteredCollections() as ReadyOnlyCollection<T>[];
    }

    /** The Bruno workspaces (folders with a `workspace.yml`) that were found within the VS Code workspace folders. */
    public getBrunoWorkspaces() {
        return this.brunoWorkspaceRegistry.getRegisteredBrunoWorkspaces() as ReadonlyBrunoWorkspace[];
    }

    public getRegisteredItemAndCollection(path: string) {
        const collection = this.getAncestorCollectionForPath(path);

        const registeredData = collection
            ? this.getRegisteredItem(collection, path)
            : undefined;

        return collection && registeredData
            ? { collection, data: registeredData }
            : undefined;
    }

    public getRegisteredItem(
        collection: ReadyOnlyCollection<T>,
        itemPath: string,
    ) {
        if (
            !this.collectionRegistry
                .getRegisteredCollections()
                .some((registered) =>
                    registered.isRootDirectory(collection.getRootDirectory()),
                )
        ) {
            this.options.logger?.warn(
                `Given collection with root directory '${collection.getRootDirectory()}' is not registered. Cannot search for registered items within the given collection.`,
            );
            return undefined;
        }

        return collection.getStoredDataForPath(itemPath);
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

    /** Roots that only differ in their spelling (e.g. with and without a trailing separator) are returned once, in the spelling that was found first. */
    public getUniqueAdditionalContextRoots() {
        const uniqueRoots = new Map<string, string>();

        for (const collection of this.getRegisteredCollections()) {
            for (const root of collection.getAdditionalContextRoots()) {
                if (!uniqueRoots.has(normalizePath(root))) {
                    uniqueRoots.set(normalizePath(root), root);
                }
            }
        }

        return [...uniqueRoots.values()];
    }

    /** Returns the collections that configured exactly the given folder as an additional context root (not the ones with a root that is located somewhere above or below it). */
    public getCollectionsUsingAdditionalContextRoot(contextRoot: string) {
        return this.getRegisteredCollections().filter((collection) =>
            collection
                .getAdditionalContextRoots()
                .some(
                    (root) => normalizePath(root) == normalizePath(contextRoot),
                ),
        );
    }

    /**
     * Starts the initial cache load, if that did not happen yet. The synchronous getters only return data after this has finished.
     * Calling it again returns the same promise.
     */
    public ensureCacheIsLoaded() {
        this.initialCacheLoad ??= this.loadInitially().catch((e) => {
            // Allows retrying on the next call.
            this.initialCacheLoad = undefined;
            throw e;
        });

        return this.initialCacheLoad;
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

        if (this.options.cacheRefreshNotifier) {
            this.options.cacheRefreshNotifier.post();
        }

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

    public dispose() {
        this.notificationBatcher.dispose();
        this.collectionRegistry.dispose();
        this.brunoWorkspaceRegistry.dispose();
        this.itemUpdateEmitterContext.done();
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

    private async loadInitially() {
        if (this.options.runInitialCacheLoad) {
            await this.options.runInitialCacheLoad(() => this.loadCache());
        } else {
            await this.loadCache();
        }

        this.hasInitialCacheLoadFinished = true;
        this.initialCacheLoadEmitter.post();
    }

    private async loadCache() {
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
