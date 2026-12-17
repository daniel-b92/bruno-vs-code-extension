import { Evt } from "evt";
import {
    CollectionData,
    CollectionModel,
    isFileRelevantForCollections,
    Logger,
    normalizePath,
    NotificationData,
    ReadyOnlyCollection,
} from "../..";

export interface BaseCollectionModelOptions {
    workspaceFolders: string[];
    logger?: Logger;
    /** Wraps the initial cache load, e.g. to show its progress. */
    runInitialCacheLoad?: (load: () => Promise<void>) => Promise<void>;
}

/** The parts of a `CollectionModel` that don't depend on where the collections come from. */
export abstract class BaseCollectionModel<T> implements CollectionModel<T> {
    constructor(private readonly baseOptions: BaseCollectionModelOptions) {}

    protected readonly subscriptionContext = Evt.newCtx();
    protected readonly itemUpdateEmitter = Evt.create<NotificationData<T>[]>();
    protected readonly additionalContextRootsEmitter =
        Evt.create<ReadyOnlyCollection<T>>();
    private readonly initialCacheLoadEmitter = Evt.create<void>();
    protected initialCacheLoad: Promise<void> | undefined = undefined;
    protected hasInitialCacheLoadFinished = false;

    public abstract getRegisteredCollections(): ReadyOnlyCollection<T>[];

    public abstract getAncestorCollectionForPath(
        itemPath: string,
    ): ReadyOnlyCollection<T> | undefined;

    public abstract refreshCache(): Promise<void>;

    /** Loads all collections. */
    protected abstract loadCache(): Promise<void>;

    public subscribeToUpdates(callback: (e: NotificationData<T>[]) => void) {
        this.itemUpdateEmitter.attach(this.subscriptionContext, callback);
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
            this.subscriptionContext,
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
            this.subscriptionContext,
            callback,
        );
    }

    /**
     * Whether opening or editing the given file requires the cache to be loaded.
     */
    public isFileRelevantForCollections(filePath: string) {
        return isFileRelevantForCollections(
            filePath,
            this.baseOptions.workspaceFolders,
        );
    }

    public getRegisteredItemAndCollection(path: string) {
        const collection = this.getAncestorCollectionForPath(path);

        const registeredData: CollectionData<T> | undefined = collection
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
            !this.getRegisteredCollections().some((registered) =>
                registered.isRootDirectory(collection.getRootDirectory()),
            )
        ) {
            this.baseOptions.logger?.warn(
                `Given collection with root directory '${collection.getRootDirectory()}' is not registered. Cannot search for registered items within the given collection.`,
            );
            return undefined;
        }

        return collection.getStoredDataForPath(itemPath);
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

    public dispose() {
        this.subscriptionContext.done();
    }

    private async loadInitially() {
        if (this.baseOptions.runInitialCacheLoad) {
            await this.baseOptions.runInitialCacheLoad(() => this.loadCache());
        } else {
            await this.loadCache();
        }

        this.hasInitialCacheLoadFinished = true;
        this.initialCacheLoadEmitter.post();
    }
}
