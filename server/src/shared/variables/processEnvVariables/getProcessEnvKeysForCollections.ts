import { normalizePath } from "@global_shared";
import { TypedCollection } from "../..";

export interface ProcessEnvKeySource {
    envFilePath: string;
    /** Whether the file is in the folder of a Bruno workspace (instead of the root directory of a collection). */
    isBrunoWorkspaceFile: boolean;
    collectionName?: string;
    /** Only set for files of Bruno workspaces and only if the name of the workspace is relevant for the user. */
    brunoWorkspaceName?: string;
}

export interface ProcessEnvKeyWithSources {
    key: string;
    /** The `.env` files that define the key. Files of collections come first, since they take precedence over the ones of Bruno workspaces. */
    sources: ProcessEnvKeySource[];
}

export type CollectionWithProcessEnvFiles = {
    collection: Pick<
        TypedCollection,
        "getProcessEnvFile" | "getBrunoWorkspace"
    >;
    collectionName?: string;
    /** The name that is shown for the `.env` file of the Bruno workspace of the collection (if any). */
    brunoWorkspaceName?: string;
};

/**
 * Returns each key of the `.env` files of the given collections (and of their Bruno workspaces) once, in the order in which they were found.
 * Only keys are known, never values.
 */
export function getProcessEnvKeysForCollections(
    collections: CollectionWithProcessEnvFiles[],
): ProcessEnvKeyWithSources[] {
    const keys = new Map<string, ProcessEnvKeyWithSources>();
    const addSources = (
        envFile: { path: string; variables: { key: string }[] } | undefined,
        source: Omit<ProcessEnvKeySource, "envFilePath">,
    ) => {
        for (const { key } of envFile?.variables ?? []) {
            const entry = keys.get(key) ?? { key, sources: [] };

            // A Bruno workspace is shared by all of its collections.
            if (
                !entry.sources.some(
                    ({ envFilePath }) =>
                        // The paths of collections and Bruno workspaces can differ in the case of the drive letter on Windows.
                        normalizePath(envFilePath, false) ==
                        normalizePath(envFile!.path, false),
                )
            ) {
                entry.sources.push({ ...source, envFilePath: envFile!.path });
            }
            keys.set(key, entry);
        }
    };

    for (const { collection, collectionName } of collections) {
        addSources(collection.getProcessEnvFile(), {
            isBrunoWorkspaceFile: false,
            collectionName,
        });
    }

    for (const { collection, brunoWorkspaceName } of collections) {
        addSources(collection.getBrunoWorkspace()?.getProcessEnvFile(), {
            isBrunoWorkspaceFile: true,
            brunoWorkspaceName,
        });
    }

    return [...keys.values()];
}
