import {
    BrunoWorkspace,
    checkIfPathExistsAsync,
    FileChangeType,
    getFileContent,
    Logger,
    parseYamlWorkspaceFile,
    WORKSPACE_FILE_NAME,
} from "../../..";
import { CollectionRegistry } from "../collectionRegistry";
import { join } from "path";
import { collectionItemProviderLogPrefix } from "../collectionItemProviderLogPrefix";
import { LatestReadTracker } from "../latestReadTracker";
import { readProcessEnvFile } from "../readProcessEnvFile";
import { createGlobalEnvironmentFileInstance } from "../yamlFormat/createYamlCollectionItems";
import { assignBrunoWorkspacesToCollections } from "./assignBrunoWorkspacesToCollections";
import { BrunoWorkspacePathKind } from "./brunoWorkspacePaths";
import { BrunoWorkspaceRegistry } from "./brunoWorkspaceRegistry";
import { resolveBrunoWorkspaceCollectionPaths } from "./resolveBrunoWorkspaceCollectionPaths";

export interface BrunoWorkspaceFileChangeHandlerDependencies<T> {
    brunoWorkspaceRegistry: BrunoWorkspaceRegistry;
    collectionRegistry: CollectionRegistry<T>;
    logger?: Logger;
}

/** Keeps the cached data of the Bruno workspaces up to date. */
export class BrunoWorkspaceFileChangeHandler<T> {
    constructor(
        private readonly dependencies: BrunoWorkspaceFileChangeHandlerDependencies<T>,
    ) {}

    // Separate from the tracker for the collections, since the `.env` file of a collection and of a Bruno workspace can be the same file.
    private readTracker = new LatestReadTracker();

    /** Updates the cached data of a Bruno workspace for changes of its relevant files. Other paths are ignored. */
    public async handleFileChange(path: string, changeType: FileChangeType) {
        const { brunoWorkspaceRegistry, logger } = this.dependencies;
        const match = brunoWorkspaceRegistry.getBrunoWorkspaceForPath(path);

        if (!match) {
            return;
        }

        const { workspace, kind } = match;
        const isDeletion = changeType == FileChangeType.Deleted;

        logger?.info(
            `${collectionItemProviderLogPrefix} ${changeType} event for '${path}' in Bruno workspace '${workspace.getName()}'.`,
        );

        switch (kind) {
            case BrunoWorkspacePathKind.WorkspaceFile:
                if (isDeletion) {
                    this.handleBrunoWorkspaceDeletion(workspace);
                } else {
                    await this.updateBrunoWorkspaceFile(workspace, path);
                }
                break;

            case BrunoWorkspacePathKind.ProcessEnvFile:
                await this.readTracker.readLatest(
                    path,
                    () => readProcessEnvFile(workspace.getRootDirectory()),
                    (file) => workspace.setProcessEnvFile(file),
                );
                break;

            case BrunoWorkspacePathKind.EnvironmentsFolder:
                if (isDeletion) {
                    this.readTracker.invalidateFilesIn(path);
                    workspace.clearEnvironments();
                }
                // Environments in a created folder are reported separately.
                break;

            case BrunoWorkspacePathKind.GlobalEnvironmentFile:
                if (isDeletion) {
                    this.readTracker.invalidate(path);
                    workspace.removeEnvironment(path);
                } else {
                    await this.readTracker.readLatest(
                        path,
                        () => createGlobalEnvironmentFileInstance(path),
                        (file) =>
                            // The file does not exist anymore (e.g. it was deleted while the event was handled).
                            file
                                ? workspace.setEnvironment(file)
                                : workspace.removeEnvironment(path),
                    );
                }
                break;
        }
    }

    /**
     * Reads the `workspace.yml` of a registered Bruno workspace again.
     * It is first read before the workspace is watched, since it is needed for registering it.
     * So this should be called once the watcher is ready, to not miss changes in between.
     */
    public async reloadWorkspaceFile(workspace: BrunoWorkspace) {
        const workspaceFilePath = join(
            workspace.getRootDirectory(),
            WORKSPACE_FILE_NAME,
        );

        if (await checkIfPathExistsAsync(workspaceFilePath)) {
            await this.updateBrunoWorkspaceFile(workspace, workspaceFilePath);
        } else {
            this.handleBrunoWorkspaceDeletion(workspace);
        }
    }

    private handleBrunoWorkspaceDeletion(workspace: BrunoWorkspace) {
        this.dependencies.brunoWorkspaceRegistry.unregisterBrunoWorkspace(
            workspace.getRootDirectory(),
        );
        this.assignBrunoWorkspaces();
    }

    private async updateBrunoWorkspaceFile(
        workspace: BrunoWorkspace,
        workspaceFilePath: string,
    ) {
        await this.readTracker.readLatest(
            workspaceFilePath,
            async () => {
                const content = await getFileContent(workspaceFilePath);

                return content === undefined
                    ? undefined
                    : parseYamlWorkspaceFile(content);
            },
            (parsed) => {
                // An unreadable or invalid file (e.g. in the middle of an edit) keeps the last known state.
                if (!parsed) {
                    this.dependencies.logger?.debug(
                        `${collectionItemProviderLogPrefix} Ignoring the change of '${workspaceFilePath}', since it is unreadable or not valid. Keeping the last known state of the Bruno workspace.`,
                    );
                    return;
                }

                workspace.setName(parsed.name);
                workspace.setCollectionRootDirectories(
                    resolveBrunoWorkspaceCollectionPaths(
                        workspace.getRootDirectory(),
                        parsed.collectionPaths,
                    ),
                );
                this.assignBrunoWorkspaces();
            },
        );
    }

    private assignBrunoWorkspaces() {
        const { collectionRegistry, brunoWorkspaceRegistry, logger } =
            this.dependencies;

        assignBrunoWorkspacesToCollections(
            collectionRegistry.getRegisteredCollections(),
            brunoWorkspaceRegistry.getRegisteredBrunoWorkspaces(),
            logger,
        );
    }
}
