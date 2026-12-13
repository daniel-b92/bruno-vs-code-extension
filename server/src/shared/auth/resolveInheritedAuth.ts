import {
    AuthDefinition,
    AuthTypes,
    inheritAuthValue,
    isCollectionDirectory,
    Range,
} from "@global_shared";
import { dirname } from "path";
import { TypedCollection } from "../interfaces";

export type ResolvedAuth =
    | { kind: "defined"; sourcePath: string; definition: AuthDefinition }
    /** Without a source path, the collection has no settings file. */
    | { kind: "noAuth"; sourcePath?: string; range?: Range };

/**
 * Determines the auth like Bruno does it: the one of the nearest folder whose settings define an auth other than `inherit`, or else the one of the collection.
 * A folder with the mode `none` ends the inheritance with "no auth".
 */
export function resolveInheritedAuth(
    collection: TypedCollection,
    /** For a request: its own folder. For a folder settings file: the parent of its folder. */
    firstFolderPath: string,
): ResolvedAuth {
    for (
        let folderPath = firstFolderPath;
        // The second condition prevents an endless loop for paths outside of the collection.
        !collection.isRootDirectory(folderPath) &&
        folderPath != dirname(folderPath);
        folderPath = dirname(folderPath)
    ) {
        const { sourcePath, auth } = getSettingsOfDirectory(
            collection,
            folderPath,
        );

        if (auth && auth.mode != inheritAuthValue) {
            return toResolvedAuth(sourcePath, auth);
        }
    }

    const { sourcePath, auth } = getSettingsOfDirectory(
        collection,
        collection.getRootDirectory(),
    );

    return toResolvedAuth(sourcePath, auth);
}

function getSettingsOfDirectory(collection: TypedCollection, path: string) {
    const data = collection.getStoredDataForPath(path);

    return data && isCollectionDirectory(data.item)
        ? {
              sourcePath: data.item.getSettingsFilePath(),
              auth: data.additionalData?.auth,
          }
        : {};
}

function toResolvedAuth(
    sourcePath: string | undefined,
    auth: AuthDefinition | undefined,
): ResolvedAuth {
    return sourcePath &&
        auth &&
        auth.mode != AuthTypes.None &&
        // Only possible for the collection, where it is invalid.
        auth.mode != inheritAuthValue
        ? { kind: "defined", sourcePath, definition: auth }
        : { kind: "noAuth", sourcePath, range: auth?.range };
}
