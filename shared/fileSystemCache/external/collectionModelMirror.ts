import { Evt } from "evt";
import {
    Collection,
    CollectionModelChange,
    CollectionModelDidChangeParams,
    CollectionModelMethod,
    CollectionModelSnapshot,
    CollectionModelSyncPathsParams,
    CollectionModelSyncPathsResult,
    FileChangeType,
    Logger,
    NotificationData,
    ReadyOnlyCollection,
} from "../..";
import { BaseCollectionModel } from "../internal/baseCollectionModel";
import { CollectionRegistry } from "../internal/collectionRegistry";
import {
    createCollectionDataFromDto,
    createCollectionFromDto,
} from "../internal/createCollectionFromDto";

export interface CollectionModelMirrorOptions {
    workspaceFolders: string[];
    /** Sends a request to the language server. Requests that are sent while the server is starting must wait for it. */
    sendRequest: <R>(
        method: CollectionModelMethod,
        params?: object,
    ) => Promise<R>;
    logger?: Logger;
    /** Wraps the initial cache load, e.g. to show its progress. */
    runInitialCacheLoad?: (load: () => Promise<void>) => Promise<void>;
    /** How long to wait at most for the changes of synced paths. */
    syncTimeoutInMillis?: number;
}

/**
 * A read-only replica of the collections of the language server, for the language client.
 * It is built from a snapshot and then patched by the changes that the server reports.
 */
export class CollectionModelMirror extends BaseCollectionModel<undefined> {
    constructor(private readonly options: CollectionModelMirrorOptions) {
        super(options);
    }

    private readonly logPrefix = "[CollectionModelMirror]";
    private readonly reloadEmitter = Evt.create<void>();
    private collectionRegistry = new CollectionRegistry<undefined>();
    /** The revision of the replica. `undefined`, as long as there is no snapshot of the current server process. */
    private revision: number | undefined = undefined;
    /** The changes that have been received while waiting for a snapshot. */
    private bufferedChanges: CollectionModelDidChangeParams[] = [];
    private pendingSnapshotRequests = 0;
    private serverGeneration = 0;
    private hasServerStopped = false;
    private isLoadRequested = false;
    private revisionWaiters = new Set<{
        revision: number;
        done: () => void;
    }>();

    public getRegisteredCollections(): ReadyOnlyCollection<undefined>[] {
        return this.collectionRegistry.getRegisteredCollections();
    }

    public getAncestorCollectionForPath(
        itemPath: string,
    ): ReadyOnlyCollection<undefined> | undefined {
        return this.collectionRegistry.getAncestorCollectionForPath(itemPath);
    }

    public override ensureCacheIsLoaded() {
        this.isLoadRequested = true;
        return super.ensureCacheIsLoaded();
    }

    /**
     * Lets the server reload all collections and notifies the subscribers of `subscribeToReload`. If they have not been loaded yet, this counts as the initial load.
     * Does not throw, so that the last known state is kept if the server can't be reached.
     */
    public async refreshCache() {
        try {
            if (this.initialCacheLoad) {
                await this.initialCacheLoad;
                await this.requestSnapshot(CollectionModelMethod.Refresh);
            } else {
                // E.g. a retry after the initial load failed. Subscribers might show that failure until they are notified.
                await this.ensureCacheIsLoaded();
            }
            this.reloadEmitter.post();
        } catch (e) {
            this.logError("Refreshing the collections failed", e);
        }
    }

    /**
     * Makes the server apply the current state of the given files and folders and waits until the changes have arrived.
     * Does not throw, since the changes also arrive later, if the server notices them by itself.
     */
    public async syncPaths(paths: string[]) {
        if (!this.hasInitialCacheLoadFinished) {
            return;
        }

        try {
            const params: CollectionModelSyncPathsParams = { paths };
            const { revision } =
                await this.options.sendRequest<CollectionModelSyncPathsResult>(
                    CollectionModelMethod.SyncPaths,
                    params,
                );
            await this.waitForRevision(revision);
        } catch (e) {
            this.logError(
                `Syncing the paths '${paths.join("', '")}' failed`,
                e,
            );
        }
    }

    /** The callback is called, whenever all collections have been replaced, i.e. after a refresh or after a restart of the language server. */
    public subscribeToReload(callback: () => void) {
        this.reloadEmitter.attach(this.subscriptionContext, callback);
    }

    public handleDidChange(params: CollectionModelDidChangeParams) {
        if (this.pendingSnapshotRequests > 0) {
            this.bufferedChanges.push(params);
        }

        this.applyChanges(params);
    }

    /** The getters keep returning the last known state, until a new server is running. */
    public handleServerStopped() {
        this.hasServerStopped = true;
        this.serverGeneration++;
        // The new server starts counting the revisions from the beginning.
        this.revision = undefined;
        this.bufferedChanges = [];
        this.settleRevisionWaiters();
    }

    /** Replaces the replica, if the server has been restarted. Does nothing for the first start of the server. */
    public async handleServerRunning() {
        if (!this.hasServerStopped) {
            return;
        }
        this.hasServerStopped = false;

        if (!this.isLoadRequested) {
            return;
        }

        try {
            if (this.hasInitialCacheLoadFinished) {
                await this.requestSnapshot(CollectionModelMethod.EnsureLoaded);
            } else {
                await this.ensureCacheIsLoaded();
            }
            this.reloadEmitter.post();
        } catch (e) {
            this.logError(
                "Loading the collections after a restart of the language server failed",
                e,
            );
        }
    }

    public override dispose() {
        this.settleRevisionWaiters();
        this.collectionRegistry.dispose();
        super.dispose();
    }

    protected async loadCache() {
        try {
            await this.requestSnapshot(CollectionModelMethod.EnsureLoaded);
        } catch (e) {
            this.logError("Loading the collections failed", e);
            throw e;
        }
    }

    private async requestSnapshot(method: CollectionModelMethod) {
        const generation = this.serverGeneration;
        this.pendingSnapshotRequests++;

        try {
            const snapshot =
                await this.options.sendRequest<CollectionModelSnapshot>(method);

            if (generation != this.serverGeneration) {
                throw new Error(
                    "The language server has been stopped while loading the collections.",
                );
            }

            this.applySnapshot(snapshot);
        } finally {
            this.pendingSnapshotRequests--;

            if (this.pendingSnapshotRequests == 0) {
                this.bufferedChanges = [];
            }
        }
    }

    private applySnapshot({ revision, collections }: CollectionModelSnapshot) {
        const registry = new CollectionRegistry<undefined>();
        collections.forEach((collection) =>
            registry.registerCollection(createCollectionFromDto(collection)),
        );

        this.collectionRegistry = registry;
        this.revision = revision;

        // Changes that are newer than the snapshot must not get lost.
        this.bufferedChanges.forEach((params) => this.applyChanges(params));
        this.settleRevisionWaiters();
    }

    private applyChanges({
        revision,
        changes,
    }: CollectionModelDidChangeParams) {
        if (this.revision === undefined || revision <= this.revision) {
            return;
        }
        this.revision = revision;

        const notifications = changes.flatMap(
            (change) => this.applyChange(change) ?? [],
        );

        if (notifications.length > 0) {
            this.itemUpdateEmitter.post(notifications);
        }
        this.settleRevisionWaiters();
    }

    /** Returns the notification for the subscribers of the item updates, if there is one. */
    private applyChange(
        change: CollectionModelChange,
    ): NotificationData<undefined> | undefined {
        const rootDirectory =
            change.kind == "itemChanged"
                ? change.collectionRoot
                : change.rootDirectory;
        const collection = this.collectionRegistry
            .getRegisteredCollections()
            .find((registered) => registered.isRootDirectory(rootDirectory));

        if (!collection) {
            this.options.logger?.debug(
                `${this.logPrefix} Ignoring change for unknown collection '${rootDirectory}'.`,
            );
            return undefined;
        }

        switch (change.kind) {
            case "itemChanged":
                return this.applyItemChange(collection, change);
            case "collectionRemoved":
                this.collectionRegistry.unregisterCollection(rootDirectory);

                return {
                    collection,
                    data: collection.getStoredDataForPath(
                        collection.getRootDirectory(),
                    )!,
                    updateType: FileChangeType.Deleted,
                };
            case "contextRootsChanged":
                collection.setAdditionalContextRoots(
                    change.additionalContextRoots,
                );
                this.additionalContextRootsEmitter.post(collection);
                return undefined;
        }
    }

    private applyItemChange(
        collection: Collection<undefined>,
        {
            updateType,
            item,
            changedData,
        }: Extract<CollectionModelChange, { kind: "itemChanged" }>,
    ): NotificationData<undefined> {
        if (updateType == FileChangeType.Deleted) {
            const registered = collection.getStoredDataForPath(item.path);

            if (registered) {
                collection.removeTestItemAndDescendants(registered.item);
            }

            return {
                collection,
                data: registered ?? createCollectionDataFromDto(item),
                updateType,
            };
        }

        const data = createCollectionDataFromDto(item);
        collection.removeTestItemIfRegistered(item.path);
        collection.addItem(data);

        return updateType == FileChangeType.Modified
            ? {
                  collection,
                  data,
                  updateType,
                  changedData: changedData && {
                      ...changedData,
                      additionalDataChanged: false,
                  },
              }
            : { collection, data, updateType };
    }

    private waitForRevision(revision: number) {
        if (this.revision === undefined || this.revision >= revision) {
            return Promise.resolve();
        }

        return new Promise<void>((resolve) => {
            const timeout = setTimeout(() => {
                this.options.logger?.warn(
                    `${this.logPrefix} Timed out while waiting for revision ${revision}.`,
                );
                waiter.done();
            }, this.options.syncTimeoutInMillis ?? 5_000);
            const waiter = {
                revision,
                done: () => {
                    clearTimeout(timeout);
                    this.revisionWaiters.delete(waiter);
                    resolve();
                },
            };
            this.revisionWaiters.add(waiter);
        });
    }

    /** Resolves the waiters whose revision has been reached. Without a revision, nothing can be waited for. */
    private settleRevisionWaiters() {
        for (const waiter of [...this.revisionWaiters]) {
            if (
                this.revision === undefined ||
                this.revision >= waiter.revision
            ) {
                waiter.done();
            }
        }
    }

    private logError(message: string, error: unknown) {
        this.options.logger?.error(
            `${this.logPrefix} ${message}: ${error instanceof Error ? error.message : String(error)}`,
        );
    }
}
