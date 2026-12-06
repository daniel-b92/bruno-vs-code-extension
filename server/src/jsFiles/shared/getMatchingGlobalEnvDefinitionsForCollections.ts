import {
    getMatchingDefinitionsFromEnvFiles,
    normalizePath,
} from "@global_shared";
import { JsFileInContextRootRequest } from "../../shared";
import { getBrunoWorkspaceNamesForDisplay } from "./getBrunoWorkspaceNamesForDisplay";

/**
 * Returns the definitions of global environment variables for the Bruno workspaces of all given collections, sorted by workspace.
 * A workspace is only used once, even if multiple collections belong to it.
 * If the names of the workspaces are relevant (see `getBrunoWorkspaceNamesForDisplay`), the matches are assigned to them (in the field for the collection name of the matches).
 */
export function getMatchingGlobalEnvDefinitionsForCollections(
    collections: JsFileInContextRootRequest["collections"],
    variableNameForFiltering: string | undefined,
) {
    const workspaceNames = getBrunoWorkspaceNamesForDisplay(collections);
    const brunoWorkspaces = new Map(
        collections.flatMap(({ collection }) => {
            const workspace = collection.getBrunoWorkspace();

            return workspace
                ? [[normalizePath(workspace.getRootDirectory()), workspace]]
                : [];
        }),
    );

    return [...brunoWorkspaces]
        .map(([key, workspace]) => ({
            workspaceName: workspaceNames.get(key),
            matches: getMatchingDefinitionsFromEnvFiles(
                workspace,
                variableNameForFiltering,
            ),
        }))
        .sort((a, b) =>
            (a.workspaceName ?? "").localeCompare(b.workspaceName ?? ""),
        )
        .flatMap(({ workspaceName, matches }) =>
            matches.map((match) => ({
                ...match,
                collectionName: workspaceName,
            })),
        );
}
