import { TypedCollection } from "../..";

export interface ProcessEnvKeyWithSources {
    key: string;
    /** The `.env` files that define the key (one per collection). */
    sources: { envFilePath: string; collectionName?: string }[];
}

/**
 * Returns each key of the `.env` files of the given collections once, in the order in which they were found.
 * Only keys are known, never values.
 */
export function getProcessEnvKeysForCollections(
    collections: {
        collection: Pick<TypedCollection, "getProcessEnvFile">;
        collectionName?: string;
    }[],
): ProcessEnvKeyWithSources[] {
    const keys = new Map<string, ProcessEnvKeyWithSources>();

    for (const { collection, collectionName } of collections) {
        const envFile = collection.getProcessEnvFile();

        for (const { key } of envFile?.variables ?? []) {
            const entry = keys.get(key) ?? { key, sources: [] };
            entry.sources.push({ envFilePath: envFile!.path, collectionName });
            keys.set(key, entry);
        }
    }

    return [...keys.values()];
}
