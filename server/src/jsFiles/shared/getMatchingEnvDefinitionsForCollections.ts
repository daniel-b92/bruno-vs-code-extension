import { getMatchingDefinitionsFromEnvFiles } from "@global_shared";
import { JsFileInContextRootRequest } from "../../shared";
import { getCollectionNamesForDisplay } from "./getCollectionNamesForDisplay";

/**
 * Returns the definitions of persistent environment variables for all given collections, sorted by collection.
 * If `showCollectionNames` is set, the matches are assigned to a name that is unique among the given collections.
 */
export function getMatchingEnvDefinitionsForCollections(
    collections: JsFileInContextRootRequest["collections"],
    variableNameForFiltering: string | undefined,
    showCollectionNames: boolean,
) {
    const collectionNames = getCollectionNamesForDisplay(collections);

    return collections
        .map(({ collection, configuredEnvironmentName }) => ({
            collectionName: showCollectionNames
                ? collectionNames.get(collection.getRootDirectory())
                : undefined,
            matches: getMatchingDefinitionsFromEnvFiles(
                collection,
                variableNameForFiltering,
                configuredEnvironmentName,
            ),
        }))
        .sort((a, b) =>
            (a.collectionName ?? "").localeCompare(b.collectionName ?? ""),
        )
        .flatMap(({ collectionName, matches }) =>
            matches.map((match) => ({ ...match, collectionName })),
        );
}
