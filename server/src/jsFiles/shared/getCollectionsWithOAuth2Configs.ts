import { JsFileInContextRootRequest } from "../../shared";
import { CollectionWithOAuth2Configs } from "../../shared/variables/oAuth2Credentials/getOAuth2TokenIdsForCollections";
import { getCollectionNamesForDisplay } from "./getCollectionNamesForDisplay";

/** Adds the names of the collections that are shown for the OAuth2 token IDs. */
export function getCollectionsWithOAuth2Configs(
    collections: JsFileInContextRootRequest["collections"],
): CollectionWithOAuth2Configs[] {
    const collectionNames = getCollectionNamesForDisplay(collections);

    return collections.map(({ collection }) => ({
        collection,
        collectionName: collectionNames.get(collection.getRootDirectory()),
    }));
}
