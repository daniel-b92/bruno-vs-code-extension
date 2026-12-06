import {
    getMatchingDefinitionsFromEnvFiles,
    normalizePath,
} from "@global_shared";
import { JsFileInContextRootRequest } from "../../shared";

/**
 * Returns the definitions of global environment variables for the Bruno workspaces of all given collections, sorted by workspace.
 * A workspace is only used once, even if multiple collections belong to it.
 * If `showWorkspaceNames` is set, the matches are assigned to the name of their workspace (in the field for the collection name of the matches).
 */
export function getMatchingGlobalEnvDefinitionsForCollections(
    collections: JsFileInContextRootRequest["collections"],
    variableNameForFiltering: string | undefined,
    showWorkspaceNames: boolean,
) {
    const brunoWorkspaces = new Map(
        collections.flatMap(({ collection }) => {
            const workspace = collection.getBrunoWorkspace();

            return workspace
                ? [[normalizePath(workspace.getRootDirectory()), workspace]]
                : [];
        }),
    );

    return [...brunoWorkspaces.values()]
        .map((workspace) => ({
            workspaceName: showWorkspaceNames ? workspace.getName() : undefined,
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
