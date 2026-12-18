import {
    CollectionData,
    CollectionModel,
    ReadyOnlyCollection,
} from "@global_shared";

/** The collections of the language server, as they are available in the client. */
export interface TypedCollectionItemProvider extends CollectionModel<undefined> {
    /** Waits until the current state of the given files and folders is part of the model, e.g. after writing them. */
    syncPaths(paths: string[]): Promise<void>;
    /** The callback is called, whenever all collections have been replaced, i.e. after a refresh or after a restart of the language server. */
    subscribeToReload(callback: () => void): void;
}

export type TypedCollection = ReadyOnlyCollection<undefined>;

export type TypedCollectionData = CollectionData<undefined>;
