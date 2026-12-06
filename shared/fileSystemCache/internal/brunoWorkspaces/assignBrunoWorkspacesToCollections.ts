import { BrunoWorkspace, Collection, Logger, normalizePath } from "../../..";

/**
 * Links each collection to the Bruno workspace that lists its root directory in the `workspace.yml` (or removes the link, if there is none).
 * The paths are compared after resolving them, so collections outside of the workspace folder are matched as well.
 * If multiple workspaces list the same collection, the first one by root directory is used.
 */
export function assignBrunoWorkspacesToCollections<T>(
    collections: Collection<T>[],
    brunoWorkspaces: BrunoWorkspace[],
    logger?: Logger,
) {
    const sortedWorkspaces = brunoWorkspaces
        .slice()
        .sort((a, b) =>
            normalizePath(a.getRootDirectory()).localeCompare(
                normalizePath(b.getRootDirectory()),
            ),
        );

    for (const collection of collections) {
        const collectionRoot = normalizePath(collection.getRootDirectory());
        const matching = sortedWorkspaces.filter((workspace) =>
            workspace
                .getCollectionRootDirectories()
                .some((root) => normalizePath(root) == collectionRoot),
        );

        if (matching.length > 1) {
            logger?.warn(
                `Collection '${collection.getRootDirectory()}' is listed by multiple Bruno workspaces (${matching
                    .map((workspace) => `'${workspace.getRootDirectory()}'`)
                    .join(
                        ", ",
                    )}). Using the one in '${matching[0].getRootDirectory()}'.`,
            );
        }

        collection.setBrunoWorkspace(matching[0]);
    }
}
