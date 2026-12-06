import { resolve } from "path";
import { normalizePath } from "../../..";

/**
 * Resolves the collection paths of a `workspace.yml` against the workspace folder.
 * Relative paths (also those that leave the workspace folder, e.g. `../../other/col`) and absolute paths are supported.
 */
export function resolveBrunoWorkspaceCollectionPaths(
    workspaceRoot: string,
    collectionPaths: string[],
) {
    return collectionPaths.map((path) =>
        normalizePath(resolve(workspaceRoot, path)),
    );
}
