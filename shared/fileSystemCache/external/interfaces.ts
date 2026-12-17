import {
    Collection,
    CollectionData,
    FileChangeType,
    ReadyOnlyCollection,
} from "../..";

export type NotificationData<T> = NotificationBaseData<T> &
    (
        | {
              updateType: FileChangeType.Created | FileChangeType.Deleted;
          }
        | {
              updateType: FileChangeType.Modified;
              changedData?: {
                  sequenceChanged: boolean;
                  tagsChanged: boolean;
                  additionalDataChanged: boolean;
              };
          }
    );

interface NotificationBaseData<T> {
    collection: Collection<T>;
    data: CollectionData<T>;
}

/** The read access to the collections that is available in the language server as well as in the language client. */
export interface CollectionModel<T> {
    subscribeToUpdates(callback: (e: NotificationData<T>[]) => void): void;
    subscribeToInitialCacheLoad(callback: () => void): void;
    subscribeToAdditionalContextRootChanges(
        callback: (collection: ReadyOnlyCollection<T>) => void,
    ): void;
    ensureCacheIsLoaded(): Promise<void>;
    refreshCache(): Promise<void>;
    isFileRelevantForCollections(filePath: string): boolean;
    getRegisteredCollections(): ReadyOnlyCollection<T>[];
    getRegisteredItemAndCollection(path: string):
        | {
              collection: ReadyOnlyCollection<T>;
              data: CollectionData<T>;
          }
        | undefined;
    getRegisteredItem(
        collection: ReadyOnlyCollection<T>,
        itemPath: string,
    ): CollectionData<T> | undefined;
    getAncestorCollectionForPath(
        itemPath: string,
    ): ReadyOnlyCollection<T> | undefined;
    getUniqueAdditionalContextRoots(): string[];
    getCollectionsUsingAdditionalContextRoot(
        contextRoot: string,
    ): ReadyOnlyCollection<T>[];
}
