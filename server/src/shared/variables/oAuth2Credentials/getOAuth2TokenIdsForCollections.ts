import { CollectionDirectory, OAuth2TokenConfig } from "@global_shared";
import { TypedCollection } from "../..";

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
};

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

    for (const { collection, collectionName } of collections) {
        for (const {
            item,
            additionalData,
        } of collection.getAllStoredDataForCollection()) {
            for (const {
                tokenId,
                range,
                sectionName,
            } of additionalData?.oAuth2TokenConfigs ?? []) {
                if (tokenId.length == 0) {
                    continue;
                }

                const entry = tokenIds.get(tokenId) ?? {
                    tokenId,
                    definitions: [],
                };
                entry.definitions.push({
                    filePath: item.isFile()
                        ? item.getPath()
                        : ((
                              item as CollectionDirectory
                          ).getSettingsFilePath() ?? item.getPath()),
                    sectionName,
                    range,
                    collectionName,
                });
                tokenIds.set(tokenId, entry);
            }
        }
    }

    return [...tokenIds.values()];
}
