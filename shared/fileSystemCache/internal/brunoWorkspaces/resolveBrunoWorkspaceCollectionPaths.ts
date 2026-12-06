import { resolve } from "path";

/**
 * Resolves the collection paths of a `workspace.yml` against the workspace folder.
 * Relative paths (also those that leave the workspace folder, e.g. `../../other/col`) and absolute paths are supported.
 * Like Bruno, it trims the paths and accepts backslashes as separators (also on other platforms than Windows).
 */
export function resolveBrunoWorkspaceCollectionPaths(
    workspaceRoot: string,
    collectionPaths: string[],
) {
    return collectionPaths.map((path) =>
        resolve(workspaceRoot, path.trim().replace(/\\/g, "/")),
    );
}
