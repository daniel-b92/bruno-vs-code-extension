import { BrunoWorkspace, CollectionWatcher, normalizePath } from "../../..";
import {
    BrunoWorkspacePathKind,
    getBrunoWorkspacePathKind,
} from "./brunoWorkspacePaths";

export class BrunoWorkspaceRegistry {
    constructor(private collectionWatcher: CollectionWatcher) {}

    private brunoWorkspaces: BrunoWorkspace[] = [];

    public getRegisteredBrunoWorkspaces() {
        return this.brunoWorkspaces.slice();
    }

    public isRegistered(rootDirectory: string) {
        return this.brunoWorkspaces.some(
            (registered) =>
                normalizePath(registered.getRootDirectory()) ==
                normalizePath(rootDirectory),
        );
    }

    /**
     * @returns A promise that resolves when the watcher reliably reports the changes of the Bruno workspace.
     * Its files should only be read afterwards, so that no change in between gets lost.
     */
    public async registerBrunoWorkspace(workspace: BrunoWorkspace) {
        if (this.isRegistered(workspace.getRootDirectory())) {
            console.warn(
                `Bruno workspace with root directory '${workspace.getRootDirectory()}' is already registered. Skipped registering it again.`,
            );
            return;
        }

        const rootDirectory = workspace.getRootDirectory();

        // Registered before the watcher is ready, so that the events of the watcher are not ignored.
        this.brunoWorkspaces.push(workspace);
        await this.collectionWatcher.startWatchingBrunoWorkspace(
            rootDirectory,
            (path) =>
                getBrunoWorkspacePathKind(rootDirectory, path) !== undefined,
        );
    }

    public unregisterBrunoWorkspace(rootDirectory: string) {
        const index = this.brunoWorkspaces.findIndex(
            (registered) =>
                normalizePath(registered.getRootDirectory()) ==
                normalizePath(rootDirectory),
        );

        if (index < 0) {
            return undefined;
        }

        const [workspace] = this.brunoWorkspaces.splice(index, 1);
        this.collectionWatcher.stopWatchingBrunoWorkspace(
            workspace.getRootDirectory(),
        );

        return workspace;
    }

    /** Returns the registered workspace for which the path is one of the watched paths (e.g. its `workspace.yml`), together with the kind of path. */
    public getBrunoWorkspaceForPath(path: string):
        | {
              workspace: BrunoWorkspace;
              kind: BrunoWorkspacePathKind;
          }
        | undefined {
        for (const workspace of this.brunoWorkspaces) {
            const kind = getBrunoWorkspacePathKind(
                workspace.getRootDirectory(),
                path,
            );

            if (kind !== undefined) {
                return { workspace, kind };
            }
        }

        return undefined;
    }

    public dispose() {
        this.brunoWorkspaces.splice(0);
    }
}
