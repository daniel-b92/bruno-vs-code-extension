import { CollectionRegistry } from "../internal/collectionRegistry";
import {
    addOrReplaceItemInCollection,
    replaceItemInCollection,
} from "../internal/addOrReplaceItemInCollection";
import { registerMissingCollectionsAndTheirItems } from "../internal/registerMissingCollectionsAndTheirItems";
import {
    normalizePath,
    CollectionWatcher,
    FileChangeType,
    BrunoFileType,
    Collection,
    CollectionFormat,
    CollectionData,
    isCollectionItemWithSequence,
    Logger,
    AdditionalCollectionDataProvider,
    getCollectionRootFilePath,
    getCollectionRootData,
    getItemType,
    NonBrunoSpecificItemType,
    NotificationData,
    ReadyOnlyCollection,
    ConflictingCollectionRootFiles,
    isFileRelevantForCollections,
    ReadonlyBrunoWorkspace,
    BrunoWorkspace,
    getFileContent,
    parseYamlWorkspaceFile,
} from "../..";
import { basename, dirname, join } from "path";
import { isModifiedItemOutdated } from "../internal/isModifiedItemOutdated";
import { compareNotificationsForBatch } from "../internal/compareNotificationsForBatch";
import { mergeNotificationsForSameItem } from "../internal/mergeNotificationsForSameItem";
import { Evt } from "evt";
import {
    PROCESS_ENV_FILE_NAME,
    readProcessEnvFile,
} from "../internal/readProcessEnvFile";
import { BrunoWorkspaceRegistry } from "../internal/brunoWorkspaces/brunoWorkspaceRegistry";
import { BrunoWorkspacePathKind } from "../internal/brunoWorkspaces/brunoWorkspacePaths";
import { resolveBrunoWorkspaceCollectionPaths } from "../internal/brunoWorkspaces/resolveBrunoWorkspaceCollectionPaths";
import { assignBrunoWorkspacesToCollections } from "../internal/brunoWorkspaces/assignBrunoWorkspacesToCollections";
import { createGlobalEnvironmentFileInstance } from "../internal/yamlFormat/createYamlCollectionItems";
import { LatestReadTracker } from "../internal/latestReadTracker";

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
        this.additionalContextRootsEmitter = Evt.create<void>();

        collectionWatcher.subscribeToUpdates(
            async ({ path, changeType: fileChangeType }) => {
                // The files of a Bruno workspace can additionally belong to a collection (if the workspace folder is a collection root), so the handling continues below.
                await this.handleBrunoWorkspaceFileChange(path, fileChangeType);

                const registeredCollection =
                    this.getAncestorFullCollectionForPath(path);

                if (!registeredCollection) {
                    return;
                }

                if (this.isProcessEnvFilePath(registeredCollection, path)) {
                    // The `.env` file is also registered as a regular item below (e.g. for the collection explorer).
                    // Its keys are not part of the item, so changes need to be handled separately.
                    await this.updateProcessEnvFile(registeredCollection);
                }

                if (
                    (registeredCollection.isRootDirectory(path) ||
                        this.doesPathMatchCollectionRootFile(
                            registeredCollection,
                            path,
                        )) &&
                    fileChangeType == FileChangeType.Deleted &&
                    !this.shouldPathBeIgnored(path)
                ) {
                    this.options.logger?.info(
                        `${this.commonPreMessageForLogging} Handling deletion of collection '${path}'.`,
                    );
                    this.handleCollectionDeletion(
                        registeredCollection.getRootDirectory(),
                    );
                    return;
                }

                const maybeRegisteredData =
                    registeredCollection.getStoredDataForPath(path);

                if (
                    !maybeRegisteredData &&
                    fileChangeType == FileChangeType.Created &&
                    !this.shouldPathBeIgnored(path)
                ) {
                    this.options.logger?.info(
                        `${this.commonPreMessageForLogging} creation of item '${
                            path
                        }' in collection '${basename(
                            registeredCollection.getRootDirectory(),
                        )}'.`,
                    );

                    await this.handleItemCreation(registeredCollection, path);
                } else if (
                    maybeRegisteredData &&
                    fileChangeType == FileChangeType.Deleted &&
                    !this.shouldPathBeIgnored(path)
                ) {
                    this.options.logger?.info(
                        `${this.commonPreMessageForLogging} deletion of item '${
                            path
                        }' in collection '${basename(
                            registeredCollection.getRootDirectory(),
                        )}'.`,
                    );

                    await this.handleItemDeletion(
                        registeredCollection,
                        maybeRegisteredData,
                    );
                } else if (
                    maybeRegisteredData &&
                    fileChangeType == FileChangeType.Modified &&
                    !this.shouldPathBeIgnored(path)
                ) {
                    this.options.logger?.info(
                        `${this.commonPreMessageForLogging} modification of item '${
                            path
                        }' in collection '${basename(
                            registeredCollection.getRootDirectory(),
                        )}'.`,
                    );

                    await this.handleModificationOfRegisteredItem(
                        registeredCollection,
                        maybeRegisteredData,
                    );
                }
            },
        );
    }

    private collectionRegistry: CollectionRegistry<T>;
    private brunoWorkspaceRegistry: BrunoWorkspaceRegistry;
    private itemUpdateEmitter: Evt<NotificationData<T>[]>;
    private itemUpdateEmitterContext = Evt.newCtx();
    private initialCacheLoadEmitter: Evt<void>;
    private additionalContextRootsEmitter: Evt<void>;
    private initialCacheLoad: Promise<void> | undefined = undefined;
    private hasInitialCacheLoadFinished = false;
    private notificationBatch: NotificationData<T>[] = [];
    private notificationSendEventTimer: NodeJS.Timeout | undefined = undefined;
    // Separate trackers, since the `.env` file of a collection and of a Bruno workspace can be the same file.
    private collectionFileReadTracker = new LatestReadTracker();
    private brunoWorkspaceFileReadTracker = new LatestReadTracker();
    private readonly commonPreMessageForLogging = "[CollectionItemProvider]";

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
    public subscribeToAdditionalContextRootChanges(callback: () => void) {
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
        return this.getRegisteredCollections().find((collection) =>
            normalizePath(itemPath).startsWith(
                normalizePath(collection.getRootDirectory()),
            ),
        );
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

    public async reloadCollectionRootFolderItem(collectionRoot: string) {
        const collection =
            this.getAncestorFullCollectionForPath(collectionRoot);

        if (!collection || !collection.isRootDirectory(collectionRoot)) {
            this.options.logger?.warn(
                `${this.commonPreMessageForLogging} Reloading collection root item '${collectionRoot}' failed because no matching registered collection was found.`,
            );
            return;
        }

        const oldData = collection.getStoredDataForPath(collectionRoot);

        const newData = await addOrReplaceItemInCollection({
            collection,
            fileSystemData: collectionRoot,
            additionalDataProvider: this.options.additionalDataProvider,
        });

        if (oldData && newData) {
            const {
                details: {
                    sequenceOutdated,
                    tagsOutdated,
                    additionalDataOutdated,
                },
            } = isModifiedItemOutdated(
                oldData,
                newData,
                this.options.additionalDataProvider,
            );

            await this.handleOutboundNotification({
                collection,
                data: newData,
                updateType: FileChangeType.Modified,
                changedData: {
                    additionalDataChanged: additionalDataOutdated,
                    sequenceChanged: sequenceOutdated,
                    tagsChanged: tagsOutdated,
                },
            });
        }
    }

    public dispose() {
        if (this.notificationSendEventTimer) {
            clearTimeout(this.notificationSendEventTimer);
        }

        this.collectionRegistry.dispose();
        this.brunoWorkspaceRegistry.dispose();
        this.itemUpdateEmitterContext.done();
        this.notificationBatch.splice(0);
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
            `${this.commonPreMessageForLogging} Cache refresh duration: ${Math.round(
                endTime - startTime,
            )} ms`,
        );
    }

    private handleCollectionDeletion(collectionRootDir: string) {
        const registeredCollection =
            this.collectionRegistry.unregisterCollection(collectionRootDir);

        if (registeredCollection) {
            this.handleOutboundNotification({
                collection: registeredCollection,
                data: registeredCollection.getStoredDataForPath(
                    registeredCollection.getRootDirectory(),
                ) as CollectionData<T>,
                updateType: FileChangeType.Deleted,
            });
        }
    }

    private async handleItemCreation(
        registeredCollection: Collection<T>,
        itemPath: string,
    ) {
        const collectionData = await addOrReplaceItemInCollection({
            collection: registeredCollection,
            fileSystemData: itemPath,
            additionalDataProvider: this.options.additionalDataProvider,
        });
        if (!collectionData) {
            return;
        }

        if (
            collectionData.item.getItemType() ==
            BrunoFileType.FolderSettingsFile
        ) {
            // The folder settings file can be added to an already registered folder without a preceding event for the folder itself.
            const parentFolderData = registeredCollection.getStoredDataForPath(
                dirname(itemPath),
            );

            if (
                parentFolderData &&
                isCollectionItemWithSequence(parentFolderData.item)
            ) {
                await this.handleFolderSettingsUpdate(
                    registeredCollection,
                    parentFolderData,
                );
            }
        }

        await this.handleOutboundNotification({
            collection: registeredCollection,
            data: collectionData,
            updateType: FileChangeType.Created,
        });
    }

    private async handleItemDeletion(
        registeredCollectionForItem: Collection<T>,
        data: CollectionData<T>,
    ) {
        const { item } = data;
        if (
            item.isFile() &&
            item.getItemType() == BrunoFileType.FolderSettingsFile
        ) {
            const parentFolderData =
                registeredCollectionForItem.getStoredDataForPath(
                    dirname(item.getPath()),
                );

            if (
                parentFolderData &&
                isCollectionItemWithSequence(parentFolderData.item)
            ) {
                await this.handleFolderSettingsUpdate(
                    registeredCollectionForItem,
                    parentFolderData,
                );
            }
        }

        registeredCollectionForItem.removeTestItemAndDescendants(item);

        await this.handleOutboundNotification({
            collection: registeredCollectionForItem,
            data,
            updateType: FileChangeType.Deleted,
        });
    }

    private async handleModificationOfRegisteredItem(
        collectionForItem: Collection<T>,
        collectionData: CollectionData<T>,
    ) {
        const { item: modifiedItem } = collectionData;
        const itemPath = modifiedItem.getPath();

        if (!modifiedItem.isFile()) {
            return;
        }

        if (this.doesPathMatchCollectionRootFile(collectionForItem, itemPath)) {
            const collectionRootData = await getCollectionRootData(
                collectionForItem.getRootDirectory(),
                collectionForItem.getFormat(),
            );

            if (collectionRootData) {
                const oldRoots = collectionForItem.getAdditionalContextRoots();
                const newRoots =
                    collectionRootData.additionalContextRoots ?? [];

                collectionForItem.setAdditionalContextRoots(newRoots);

                if (
                    oldRoots.length != newRoots.length ||
                    oldRoots.some((root, index) => root != newRoots[index])
                ) {
                    this.additionalContextRootsEmitter.post();
                }
            }

            // Changes to the additionalContextRoots are not relevant for the subscribers of the item updates. Therefore, no notifications
            // need to be sent for them.
            // In the yaml format, the collection root file is also the collection settings file, so it still needs to be handled below.
            if (collectionForItem.getFormat() == CollectionFormat.Bru) {
                return;
            }
        }

        if (
            await this.handleChangedItemType(collectionForItem, collectionData)
        ) {
            return;
        }

        if (
            modifiedItem.getItemType() == BrunoFileType.FolderSettingsFile ||
            modifiedItem.getItemType() == BrunoFileType.CollectionSettingsFile
        ) {
            const parentFolderData = collectionForItem.getStoredDataForPath(
                dirname(itemPath),
            );

            if (
                parentFolderData &&
                isCollectionItemWithSequence(parentFolderData.item)
            ) {
                await this.handleFolderSettingsUpdate(
                    collectionForItem,
                    parentFolderData,
                );
            }
        } else if (
            modifiedItem.getItemType() == BrunoFileType.EnvironmentFile ||
            modifiedItem.getItemType() == BrunoFileType.AppFile ||
            (isCollectionItemWithSequence(modifiedItem) &&
                modifiedItem.getItemType() == BrunoFileType.RequestFile)
        ) {
            const newData = await replaceItemInCollection({
                collection: collectionForItem,
                fileSystemData: itemPath,
                additionalDataProvider: this.options.additionalDataProvider,
            });

            if (!newData) {
                return;
            }

            const {
                details: {
                    sequenceOutdated,
                    tagsOutdated,
                    additionalDataOutdated,
                },
            } = isModifiedItemOutdated(
                collectionData,
                newData,
                this.options.additionalDataProvider,
            );

            await this.handleOutboundNotification({
                collection: collectionForItem,
                data: newData,
                updateType: FileChangeType.Modified,
                changedData:
                    sequenceOutdated || tagsOutdated || additionalDataOutdated
                        ? {
                              sequenceChanged: sequenceOutdated,
                              tagsChanged: tagsOutdated,
                              additionalDataChanged: additionalDataOutdated,
                          }
                        : undefined,
            });
        }
    }

    /**
     * The type of some files depends on their content (e.g. a file that was invalid or empty can become a valid request file).
     * If the type of such a file changed, the old item is replaced by a new one.
     *
     * @returns `true` if the type has changed and the item was replaced.
     */
    private async handleChangedItemType(
        collection: Collection<T>,
        oldData: CollectionData<T>,
    ) {
        const { item } = oldData;
        const oldType = item.getItemType();

        if (
            oldType != NonBrunoSpecificItemType.OtherFileType &&
            oldType != BrunoFileType.RequestFile &&
            oldType != BrunoFileType.AppFile
        ) {
            return false;
        }

        const newType = await getItemType(collection, item.getPath());

        if (newType === undefined || newType == oldType) {
            return false;
        }

        this.options.logger?.info(
            `${this.commonPreMessageForLogging} Type of item '${item.getPath()}' changed from '${oldType}' to '${newType}'.`,
        );

        collection.removeTestItemAndDescendants(item);
        await this.handleOutboundNotification({
            collection,
            data: oldData,
            updateType: FileChangeType.Deleted,
        });
        await this.handleItemCreation(collection, item.getPath());

        return true;
    }

    private async handleFolderSettingsUpdate(
        collection: Collection<T>,
        oldFolderData: CollectionData<T>,
    ) {
        const folderPath = oldFolderData.item.getPath();

        // All data from folder settings files currently only affects the respective collection directory item.
        // So only the directory item needs to be updated on changes.
        const newCollectionData = await addOrReplaceItemInCollection({
            collection,
            fileSystemData: folderPath,
            additionalDataProvider: this.options.additionalDataProvider,
        });
        if (!newCollectionData) {
            return;
        }

        const {
            details: { sequenceOutdated, tagsOutdated, additionalDataOutdated },
        } = isModifiedItemOutdated(
            oldFolderData,
            newCollectionData,
            this.options.additionalDataProvider,
        );

        this.handleOutboundNotification({
            collection,
            data: newCollectionData,
            updateType: FileChangeType.Modified,
            changedData: {
                sequenceChanged: sequenceOutdated,
                tagsChanged: tagsOutdated,
                additionalDataChanged: additionalDataOutdated,
            },
        });
    }

    private async handleOutboundNotification(
        notificationData: NotificationData<T>,
    ) {
        const {
            data: { item },
            updateType,
        } = notificationData;
        const path = item.getPath();

        const indexOfPendingNotification = this.notificationBatch.findIndex(
            ({ data: { item: i }, updateType: type }) =>
                normalizePath(i.getPath()) == normalizePath(path) &&
                type == updateType,
        );

        if (indexOfPendingNotification >= 0) {
            // Nothing is lost by merging: The newer notification refers to the item that is currently registered in the cache.
            this.notificationBatch[indexOfPendingNotification] =
                mergeNotificationsForSameItem(
                    this.notificationBatch[indexOfPendingNotification],
                    notificationData,
                );
            return;
        }

        this.notificationBatch.push(notificationData);
        this.resetSendEventTimer();
    }

    private resetSendEventTimer() {
        if (this.notificationSendEventTimer) {
            this.notificationSendEventTimer.refresh();
        } else {
            const timeout = 200;

            this.notificationSendEventTimer = setTimeout(() => {
                const notificationData = this.notificationBatch
                    .splice(0)
                    .sort(compareNotificationsForBatch);

                this.options.logger?.debug(
                    `${this.commonPreMessageForLogging} Firing event for a batch of ${notificationData.length} updated items.`,
                );

                this.itemUpdateEmitter.post(notificationData);
            }, timeout);
        }
    }

    private getAncestorFullCollectionForPath(itemPath: string) {
        return this.collectionRegistry
            .getRegisteredCollections()
            .find((collection) =>
                normalizePath(itemPath).startsWith(
                    normalizePath(collection.getRootDirectory()),
                ),
            );
    }

    private isProcessEnvFilePath(collection: Collection<T>, path: string) {
        return (
            basename(path) == PROCESS_ENV_FILE_NAME &&
            collection.isRootDirectory(dirname(path))
        );
    }

    private async updateProcessEnvFile(collection: Collection<T>) {
        await this.collectionFileReadTracker.readLatest(
            join(collection.getRootDirectory(), PROCESS_ENV_FILE_NAME),
            () => readProcessEnvFile(collection.getRootDirectory()),
            (file) => collection.setProcessEnvFile(file),
        );
    }

    /** Updates the cached data of a Bruno workspace for changes of its relevant files. Other paths are ignored. */
    private async handleBrunoWorkspaceFileChange(
        path: string,
        changeType: FileChangeType,
    ) {
        const match =
            this.brunoWorkspaceRegistry.getBrunoWorkspaceForPath(path);

        if (!match) {
            return;
        }

        const { workspace, kind } = match;
        const isDeletion = changeType == FileChangeType.Deleted;

        this.options.logger?.info(
            `${this.commonPreMessageForLogging} ${changeType} event for '${path}' in Bruno workspace '${workspace.getName()}'.`,
        );

        switch (kind) {
            case BrunoWorkspacePathKind.WorkspaceFile:
                if (isDeletion) {
                    this.brunoWorkspaceRegistry.unregisterBrunoWorkspace(
                        workspace.getRootDirectory(),
                    );
                    this.assignBrunoWorkspaces();
                } else {
                    await this.updateBrunoWorkspaceFile(workspace, path);
                }
                break;

            case BrunoWorkspacePathKind.ProcessEnvFile:
                await this.brunoWorkspaceFileReadTracker.readLatest(
                    path,
                    () => readProcessEnvFile(workspace.getRootDirectory()),
                    (file) => workspace.setProcessEnvFile(file),
                );
                break;

            case BrunoWorkspacePathKind.EnvironmentsFolder:
                if (isDeletion) {
                    this.brunoWorkspaceFileReadTracker.invalidateFilesIn(path);
                    workspace.clearEnvironments();
                }
                // Environments in a created folder are reported separately.
                break;

            case BrunoWorkspacePathKind.GlobalEnvironmentFile:
                if (isDeletion) {
                    this.brunoWorkspaceFileReadTracker.invalidate(path);
                    workspace.removeEnvironment(path);
                } else {
                    await this.brunoWorkspaceFileReadTracker.readLatest(
                        path,
                        () => createGlobalEnvironmentFileInstance(path),
                        (file) =>
                            // The file does not exist anymore (e.g. it was deleted while the event was handled).
                            file
                                ? workspace.setEnvironment(file)
                                : workspace.removeEnvironment(path),
                    );
                }
                break;
        }
    }

    private async updateBrunoWorkspaceFile(
        workspace: BrunoWorkspace,
        workspaceFilePath: string,
    ) {
        await this.brunoWorkspaceFileReadTracker.readLatest(
            workspaceFilePath,
            async () => {
                const content = await getFileContent(workspaceFilePath);

                return content === undefined
                    ? undefined
                    : parseYamlWorkspaceFile(content);
            },
            (parsed) => {
                // An unreadable or invalid file (e.g. in the middle of an edit) keeps the last known state.
                if (!parsed) {
                    this.options.logger?.debug(
                        `${this.commonPreMessageForLogging} Ignoring the change of '${workspaceFilePath}', since it is unreadable or not valid. Keeping the last known state of the Bruno workspace.`,
                    );
                    return;
                }

                workspace.setName(parsed.name);
                workspace.setCollectionRootDirectories(
                    resolveBrunoWorkspaceCollectionPaths(
                        workspace.getRootDirectory(),
                        parsed.collectionPaths,
                    ),
                );
                this.assignBrunoWorkspaces();
            },
        );
    }

    private assignBrunoWorkspaces() {
        assignBrunoWorkspacesToCollections(
            this.collectionRegistry.getRegisteredCollections(),
            this.brunoWorkspaceRegistry.getRegisteredBrunoWorkspaces(),
            this.options.logger,
        );
    }

    private shouldPathBeIgnored(path: string) {
        return this.options.filePathsToIgnore.some((patternToIgnore) =>
            path.match(patternToIgnore),
        );
    }

    private doesPathMatchCollectionRootFile(
        collection: Collection<T>,
        path: string,
    ) {
        return (
            normalizePath(path) ==
            normalizePath(
                getCollectionRootFilePath(
                    collection.getRootDirectory(),
                    collection.getFormat(),
                ),
            )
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
