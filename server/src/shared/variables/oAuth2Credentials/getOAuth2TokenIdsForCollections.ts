import {
    CollectionDirectory,
    normalizePath,
    OAuth2TokenConfig,
} from "@global_shared";
import { TypedCollection } from "../..";
import { VariableSectionRequest } from "../interfaces";

export interface OAuth2TokenDefinition {
    /** The file that defines the config (for directories, their settings file). */
    filePath: string;
    sectionName: string;
    range: OAuth2TokenConfig["range"];
    collectionName?: string;
}

export interface OAuth2TokenIdWithDefinitions {
    tokenId: string;
    definitions: OAuth2TokenDefinition[];
}

export type CollectionWithOAuth2Configs = {
    collection: Pick<TypedCollection, "getAllStoredDataForCollection">;
    collectionName?: string;
    /**
     * The file that is currently edited, if it belongs to the collection.
     * Its configs replace the cached ones, since the cache only knows the last saved content.
     */
    currentFile?: {
        path: string;
        oAuth2TokenConfigs: OAuth2TokenConfig[];
    };
};

/** Uses the current content of the edited file for its OAuth2 configs. */
export function getCollectionWithOAuth2Configs({
    request: { filePath },
    file: { collection, oAuth2TokenConfigs },
}: {
    request: Pick<VariableSectionRequest["request"], "filePath">;
    file: Pick<
        VariableSectionRequest["file"],
        "collection" | "oAuth2TokenConfigs"
    >;
}): CollectionWithOAuth2Configs {
    return {
        collection,
        currentFile: { path: filePath, oAuth2TokenConfigs },
    };
}

/**
 * Returns each token ID of the OAuth2 configs in the given collections once, in the order in which they were found.
 *
 * All IDs of a collection are returned, regardless of the file that is currently edited, since Bruno provides the variables for
 * every stored token of the collection.
 */
export function getOAuth2TokenIdsForCollections(
    collections: CollectionWithOAuth2Configs[],
): OAuth2TokenIdWithDefinitions[] {
    const tokenIds = new Map<string, OAuth2TokenIdWithDefinitions>();

    for (const { collection, collectionName, currentFile } of collections) {
        const normalizedCurrentPath = currentFile
            ? normalizePath(currentFile.path)
            : undefined;
        let isCurrentFileStored = false;

        const addConfigs = (filePath: string, configs: OAuth2TokenConfig[]) => {
            for (const { tokenId, range, sectionName } of configs) {
                if (tokenId.length == 0) {
                    continue;
                }

                const entry = tokenIds.get(tokenId) ?? {
                    tokenId,
                    definitions: [],
                };
                entry.definitions.push({
                    filePath,
                    sectionName,
                    range,
                    collectionName,
                });
                tokenIds.set(tokenId, entry);
            }
        };

        for (const {
            item,
            additionalData,
        } of collection.getAllStoredDataForCollection()) {
            const filePath = item.isFile()
                ? item.getPath()
                : ((item as CollectionDirectory).getSettingsFilePath() ??
                  item.getPath());

            if (
                currentFile &&
                normalizePath(filePath) == normalizedCurrentPath
            ) {
                isCurrentFileStored = true;
                addConfigs(filePath, currentFile.oAuth2TokenConfigs);
            } else {
                addConfigs(filePath, additionalData?.oAuth2TokenConfigs ?? []);
            }
        }

        if (currentFile && !isCurrentFileStored) {
            addConfigs(currentFile.path, currentFile.oAuth2TokenConfigs);
        }
    }

    return [...tokenIds.values()];
}
