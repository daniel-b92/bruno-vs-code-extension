/**
 * The custom LSP messages, by which the language server provides its collection model to the language client.
 * The changes are numbered with a revision. A snapshot contains all changes up to its revision.
 */
import { CollectionFormat, FileChangeType, ItemType } from "../..";

export enum CollectionModelMethod {
    /** Request without params. Loads the collections, if that did not happen yet, and returns a `CollectionModelSnapshot`. */
    EnsureLoaded = "bruAsCode/collectionModel/ensureLoaded",
    /** Request without params. Reloads all collections and returns a `CollectionModelSnapshot`. */
    Refresh = "bruAsCode/collectionModel/refresh",
    /**
     * Request with `CollectionModelSyncPathsParams`, returning a `CollectionModelSyncPathsResult`.
     * Applies the current state of the given files and folders (e.g. after writing them), without waiting for the file watcher.
     */
    SyncPaths = "bruAsCode/collectionModel/syncPaths",
    /** Notification from the server with `CollectionModelDidChangeParams`. */
    DidChange = "bruAsCode/collectionModel/didChange",
    /** Notification from the server with `ConflictingCollectionRootFiles[]`. */
    ConflictingRoots = "bruAsCode/collectionModel/conflictingRoots",
}

export interface CollectionItemDto {
    path: string;
    itemType: ItemType;
    sequence?: number;
    tags?: string[];
    /** Only set for directories with a settings file. */
    settingsFilePath?: string;
    /** Only set for environment files that extend another environment. */
    extendedEnvironmentName?: string;
}

export interface CollectionDto {
    rootDirectory: string;
    format: CollectionFormat;
    additionalContextRoots: string[];
    /** Includes the item for the root directory. */
    items: CollectionItemDto[];
}

export interface CollectionModelSnapshot {
    revision: number;
    collections: CollectionDto[];
}

export type CollectionModelChange =
    | {
          kind: "itemChanged";
          collectionRoot: string;
          /**
           * `Created` and `Modified` both mean that the item has to be added or replaced.
           * `Deleted` also removes the descendants of a directory. The item may be unknown to the receiver.
           */
          updateType: FileChangeType;
          item: CollectionItemDto;
          changedData?: { sequenceChanged: boolean; tagsChanged: boolean };
      }
    | { kind: "collectionRemoved"; rootDirectory: string }
    | {
          kind: "contextRootsChanged";
          rootDirectory: string;
          additionalContextRoots: string[];
      };

export interface CollectionModelDidChangeParams {
    revision: number;
    changes: CollectionModelChange[];
}

export interface CollectionModelSyncPathsParams {
    paths: string[];
}

export interface CollectionModelSyncPathsResult {
    /** The revision that contains the changes of the synced paths. */
    revision: number;
}
