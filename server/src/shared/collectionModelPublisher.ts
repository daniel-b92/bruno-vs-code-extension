import {
    BrunoFileType,
    CollectionItem,
    CollectionModelChange,
    CollectionModelDidChangeParams,
    CollectionModelSnapshot,
    CollectionModelSyncPathsParams,
    CollectionModelSyncPathsResult,
    FileChangeType,
    NotificationData,
} from "@global_shared";
import { AdditionalCollectionData, TypedCollectionItemProvider } from ".";
import {
    mapToCollectionDto,
    mapToCollectionItemDto,
} from "./mapToCollectionModelDtos";

export interface CollectionModelPublisherCallbacks {
    publishChanges: (params: CollectionModelDidChangeParams) => void;
    /** Called after the collections have been reloaded, since that is not reported as item updates. */
    onRefreshed: () => void;
}

/** Provides the collections of the server to the client: As snapshots on request and as numbered changes. */
export class CollectionModelPublisher {
    constructor(
        private readonly itemProvider: TypedCollectionItemProvider,
        private readonly callbacks: CollectionModelPublisherCallbacks,
    ) {
        this.itemUpdatesContext = itemProvider.subscribeToUpdatesWithOwnContext(
            (batch) =>
                this.publish(
                    batch.flatMap(
                        (notification) => this.mapToChange(notification) ?? [],
                    ),
                ),
        );

        itemProvider.subscribeToAdditionalContextRootChanges((collection) =>
            this.publish([
                {
                    kind: "contextRootsChanged",
                    rootDirectory: collection.getRootDirectory(),
                    additionalContextRoots:
                        collection.getAdditionalContextRoots(),
                },
            ]),
        );
    }

    private readonly itemUpdatesContext;
    private revision = 0;
    private previousRequest: Promise<unknown> = Promise.resolve();

    public ensureLoaded() {
        return this.runAfterPreviousRequests(async () => {
            await this.itemProvider.ensureCacheIsLoaded();

            return this.createSnapshot();
        });
    }

    public refresh() {
        return this.runAfterPreviousRequests(async () => {
            await this.itemProvider.refreshCache();
            this.callbacks.onRefreshed();

            return this.createSnapshot();
        });
    }

    public syncPaths({
        paths,
    }: CollectionModelSyncPathsParams): Promise<CollectionModelSyncPathsResult> {
        return this.runAfterPreviousRequests(async () => {
            await this.itemProvider.ensureCacheIsLoaded();
            await this.itemProvider.syncPaths(paths);
            this.itemProvider.flushPendingNotifications();

            return { revision: this.revision };
        });
    }

    public dispose() {
        this.itemUpdatesContext.done();
    }

    /**
     * A refresh temporarily removes all collections from the cache and two refreshes must not interleave.
     * So the requests are handled one after another.
     */
    private runAfterPreviousRequests<R>(handleRequest: () => Promise<R>) {
        const result = this.previousRequest.then(handleRequest);
        this.previousRequest = result.catch(() => undefined);

        return result;
    }

    private createSnapshot(): CollectionModelSnapshot {
        // Publishes the pending changes first, so that the revision of the snapshot covers them.
        this.itemProvider.flushPendingNotifications();

        return {
            revision: this.revision,
            collections: this.itemProvider
                .getRegisteredCollections()
                .map(mapToCollectionDto),
        };
    }

    private publish(changes: CollectionModelChange[]) {
        if (changes.length == 0) {
            return;
        }

        this.revision++;
        this.callbacks.publishChanges({ revision: this.revision, changes });
    }

    /**
     * Returns `undefined` if the notification is outdated, e.g. for an item that has been created and deleted within the same batch.
     * The batch is not sorted in the order of the changes, so the current state of the cache is decisive.
     */
    private mapToChange(
        notification: NotificationData<AdditionalCollectionData>,
    ): CollectionModelChange | undefined {
        const {
            data: { item },
        } = notification;
        const rootDirectory = notification.collection.getRootDirectory();
        const collection = this.itemProvider
            .getRegisteredCollections()
            .find((registered) => registered.isRootDirectory(rootDirectory));

        if (notification.updateType == FileChangeType.Deleted) {
            if (notification.collection.isRootDirectory(item.getPath())) {
                return collection
                    ? undefined
                    : { kind: "collectionRemoved", rootDirectory };
            }

            return collection
                ? {
                      kind: "itemChanged",
                      collectionRoot: rootDirectory,
                      updateType: FileChangeType.Deleted,
                      item: mapToCollectionItemDto(item),
                  }
                : undefined;
        }

        const currentData = collection?.getStoredDataForPath(item.getPath());

        if (!currentData) {
            return undefined;
        }

        const changedData =
            notification.updateType == FileChangeType.Modified
                ? notification.changedData
                : undefined;

        if (
            notification.updateType == FileChangeType.Modified &&
            !isModificationVisibleForClient(currentData.item, changedData)
        ) {
            return undefined;
        }

        return {
            kind: "itemChanged",
            collectionRoot: rootDirectory,
            updateType: notification.updateType,
            item: mapToCollectionItemDto(currentData.item),
            changedData: changedData
                ? {
                      sequenceChanged: changedData.sequenceChanged,
                      tagsChanged: changedData.tagsChanged,
                  }
                : undefined,
        };
    }
}

/**
 * For request and app files, the client only receives the sequence and the tags (a changed item type is reported as a deletion and a creation).
 * So a modification that changed neither of them (e.g. only the variable references) does not need to be published.
 * The other item types are always published, since they have further properties for the client (e.g. the settings file of a folder).
 */
function isModificationVisibleForClient(
    item: CollectionItem,
    changedData?: { sequenceChanged: boolean; tagsChanged: boolean },
) {
    const itemType = item.getItemType();

    return (
        (itemType != BrunoFileType.RequestFile &&
            itemType != BrunoFileType.AppFile) ||
        changedData?.sequenceChanged == true ||
        changedData?.tagsChanged == true
    );
}
