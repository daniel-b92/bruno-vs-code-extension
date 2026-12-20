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

    /**
     * @returns A promise that resolves when the watcher reliably reports the changes of the collection.
     * Its items should only be read from the file system afterwards, so that no change in between gets lost.
     */
    public async registerCollection(collection: Collection<T>) {
        if (!this.isCollectionRegistered(collection.getRootDirectory())) {
            this.collections.push(collection);

            await this.collectionWatcher?.startWatchingCollection(
                collection.getRootDirectory(),
            );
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
