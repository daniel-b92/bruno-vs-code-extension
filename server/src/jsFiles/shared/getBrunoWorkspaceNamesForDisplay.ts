import { normalizePath, ReadonlyBrunoWorkspace } from "@global_shared";
import { JsFileInContextRootRequest } from "../../shared";

/**
 * Returns the names to show for the Bruno workspaces of the given collections, by the normalized root directory of the workspace.
 *
 * The names are only relevant for the user, if the collections do not all belong to the same workspace.
 * Collections without a workspace count as well, since the variables of a workspace are not available when the script is used from them.
 * Otherwise, the result is empty.
 *
 * If multiple workspaces share the same name, their root directories are used as names, so that they can be told apart.
 */
export function getBrunoWorkspaceNamesForDisplay(
    collections: JsFileInContextRootRequest["collections"],
) {
    const workspaces = new Map<string, ReadonlyBrunoWorkspace>();
    const distinctWorkspaces = new Set<string | undefined>();

    for (const { collection } of collections) {
        const workspace = collection.getBrunoWorkspace();
        const key = workspace && normalizePath(workspace.getRootDirectory());

        distinctWorkspaces.add(key);
        if (workspace && key) {
            workspaces.set(key, workspace);
        }
    }

    if (distinctWorkspaces.size <= 1) {
        return new Map<string, string>();
    }

    return new Map(
        [...workspaces].map(([key, workspace]) => {
            const name = workspace.getName();
            const isAmbiguous =
                [...workspaces.values()].filter(
                    (other) => other.getName() == name,
                ).length > 1;

            return [key, isAmbiguous ? workspace.getRootDirectory() : name];
        }),
    );
}
