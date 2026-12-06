import { normalizePath } from "@global_shared";
import { JsFileInContextRootRequest } from "../../shared";
import { CollectionWithProcessEnvFiles } from "../../shared/variables/processEnvVariables/getProcessEnvKeysForCollections";
import { getBrunoWorkspaceNamesForDisplay } from "./getBrunoWorkspaceNamesForDisplay";
import { getCollectionNamesForDisplay } from "./getCollectionNamesForDisplay";

/** Adds the names of the collections (and of their Bruno workspaces, if they are relevant) that are shown for the `.env` files. */
export function getCollectionsWithProcessEnvFiles(
    collections: JsFileInContextRootRequest["collections"],
): CollectionWithProcessEnvFiles[] {
    const collectionNames = getCollectionNamesForDisplay(collections);
    const workspaceNames = getBrunoWorkspaceNamesForDisplay(collections);

    return collections.map(({ collection }) => {
        const workspace = collection.getBrunoWorkspace();

        return {
            collection,
            collectionName: collectionNames.get(collection.getRootDirectory()),
            brunoWorkspaceName: workspace
                ? workspaceNames.get(
                      normalizePath(workspace.getRootDirectory()),
                  )
                : undefined,
        };
    });
}
