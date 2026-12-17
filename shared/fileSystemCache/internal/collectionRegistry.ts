import { normalizePath, CollectionWatcher, Collection } from "../..";

export class CollectionRegistry<T> {
    /** Without a watcher, the registered collections are not watched for changes. */
    constructor(private collectionWatcher?: CollectionWatcher) {}

    private collections: Collection<T>[] = [];

    public getRegisteredCollections() {
        return this.collections.slice();
    }

    public getAncestorCollectionForPath(itemPath: string) {
        return this.collections.find((collection) =>
            normalizePath(itemPath).startsWith(
                normalizePath(collection.getRootDirectory()),
            ),
        );
    }

    public registerCollection(collection: Collection<T>) {
        if (!this.isCollectionRegistered(collection.getRootDirectory())) {
            this.collectionWatcher?.startWatchingCollection(
                collection.getRootDirectory(),
            );

            this.collections.push(collection);
        } else {
            console.warn(
                `Collection with root directory '${collection.getRootDirectory()}' is already registered. Skipped registering it again.`,
            );
        }
    }

    public unregisterCollection(rootDirectory: string) {
        if (this.isCollectionRegistered(rootDirectory)) {
            const collection = this.collections.splice(
                this.collections.findIndex(
                    (collection) =>
                        normalizePath(collection.getRootDirectory()) ==
                        normalizePath(rootDirectory),
                ),
                1,
            )[0];

            this.collectionWatcher?.stopWatchingCollection(rootDirectory);
            return collection;
        } else {
            console.warn(
                `No registered collection with root directory '${rootDirectory}' found for unregistering.`,
            );
            return undefined;
        }
    }

    public dispose() {
        this.collections.splice(0);
    }

    private isCollectionRegistered(rootDirectory: string) {
        return this.collections.some((registered) =>
            registered.isRootDirectory(rootDirectory),
        );
    }
}
