import {
    convertToGlobPattern,
    FileChangedEvent,
    FileChangeType,
    Logger,
    normalizePath,
} from "..";
import { getBrunoWorkspacePathKind } from "../fileSystemCache/internal/brunoWorkspaces/brunoWorkspacePaths";
import { basename } from "path";
import { glob } from "glob";
import { Evt } from "evt";
import Watcher from "watcher";

// Local TargetEvent enum matching the watcher's TargetEvent enum
// (defined locally since the package doesn't re-export it)
const enum WatcherTargetEvent {
    ADD = "add",
    ADD_DIR = "addDir",
    CHANGE = "change",
    RENAME = "rename",
    RENAME_DIR = "renameDir",
    UNLINK = "unlink",
    UNLINK_DIR = "unlinkDir",
}

export class CollectionWatcher {
    constructor(
        private fileChangedEmitter: Evt<FileChangedEvent>,
        private workSpaceFolders: string[],
        private logger?: Logger,
    ) {}

    private preMessageForLogging = "[CollectionWatcher]";
    private fileChangeEmitterContext = Evt.newCtx();

    private watchers: {
        rootDirectory: string;
        watcher: Watcher;
    }[] = [];

    private brunoWorkspaceWatchers: {
        rootDirectory: string;
        watcher: Watcher;
    }[] = [];

    public startWatchingCollection(rootDirectory: string) {
        this.logger?.info(
            `${
                this.preMessageForLogging
            } Starting to watch collection '${basename(
                rootDirectory,
            )}' for changes.`,
        );

        if (
            !this.isWithinWorkspaceFolders(rootDirectory) ||
            this.watchers.some(
                ({ rootDirectory: watched }) =>
                    normalizePath(watched) == normalizePath(rootDirectory),
            )
        ) {
            return;
        }
        const watcher = new Watcher(
            rootDirectory,
            {
                ignoreInitial: true,
                debounce: 300,
                depth: 100,
                recursive: true,
            },
            (event, path) => this.handleWatcherEvent(event, path),
        );

        this.watchers.push({ rootDirectory, watcher });
    }

    private async handleWatcherEvent(
        event: unknown,
        path: string,
        /** Paths for which the function returns `false` are not reported. */
        shouldReport: (path: string) => boolean = () => true,
    ) {
        if (!shouldReport(path)) {
            return;
        }

        switch (event as WatcherTargetEvent) {
            case WatcherTargetEvent.ADD:
                this.logger?.debug(
                    `${this.preMessageForLogging} Creation event for file '${path}'.`,
                );

                this.fileChangedEmitter.post({
                    path,
                    changeType: FileChangeType.Created,
                });

                break;

            case WatcherTargetEvent.ADD_DIR:
                const descendants = await glob(
                    `${convertToGlobPattern(path)}/**/*`,
                    { absolute: true },
                );

                this.logger?.debug(
                    `${this.preMessageForLogging} Creation event for directory '${path}' with a total of ${descendants.length} descendants.`,
                );

                // When renaming a directory with descendant items, the file system watcher only sends a notification that a directory has been created.
                // It shouldn't hurt to additionally send a notification for each descendant item here (even if it may in some cases be sent multiple times, then).
                [path]
                    .concat(descendants)
                    .filter(shouldReport)
                    .forEach((path) => {
                        this.fileChangedEmitter.post({
                            path,
                            changeType: FileChangeType.Created,
                        });
                    });
                break;

            case WatcherTargetEvent.CHANGE:
                this.logger?.debug(
                    `${this.preMessageForLogging} Modification event for path '${path}'.`,
                );

                this.fileChangedEmitter.post({
                    path,
                    changeType: FileChangeType.Modified,
                });
                break;

            case WatcherTargetEvent.UNLINK:
            case WatcherTargetEvent.UNLINK_DIR:
                this.logger?.debug(
                    `${this.preMessageForLogging} Deletion event for path '${path}'.`,
                );
                this.fileChangedEmitter.post({
                    path,
                    changeType: FileChangeType.Deleted,
                });
                break;
        }
    }

    /**
     * Watches only the files of a Bruno workspace that are relevant for the extension (see `getBrunoWorkspacePathKind`).
     * The collections within the workspace folder are not reported, since they are watched on their own.
     *
     * @returns A promise that resolves when the initial scan has finished, i.e. when changes are reliably reported.
     */
    public startWatchingBrunoWorkspace(rootDirectory: string): Promise<void> {
        this.logger?.info(
            `${
                this.preMessageForLogging
            } Starting to watch Bruno workspace '${basename(
                rootDirectory,
            )}' for changes.`,
        );

        if (
            !this.isWithinWorkspaceFolders(rootDirectory) ||
            this.brunoWorkspaceWatchers.some(
                ({ rootDirectory: watched }) =>
                    normalizePath(watched) == normalizePath(rootDirectory),
            )
        ) {
            return Promise.resolve();
        }

        const watcher = new Watcher(
            rootDirectory,
            {
                ignoreInitial: true,
                debounce: 300,
                // The relevant files are within the root or its `environments` folder (`environments/<name>.yml`).
                // With a depth of 1, the watcher does not watch the folders within them (e.g. the collections or `node_modules`).
                // The watcher's `ignore` option is not used, since it stops the events of the `environments` folder.
                depth: 1,
                recursive: true,
            },
            (event, path) =>
                this.handleWatcherEvent(
                    event,
                    path,
                    (reportedPath) =>
                        getBrunoWorkspacePathKind(
                            rootDirectory,
                            reportedPath,
                        ) !== undefined,
                ),
        );

        this.brunoWorkspaceWatchers.push({ rootDirectory, watcher });

        return new Promise((resolve) => {
            if (watcher.isReady()) {
                resolve();
            } else {
                watcher.once("ready", () => resolve());
            }
        });
    }

    public stopWatchingBrunoWorkspace(rootDirectory: string) {
        const index = this.brunoWorkspaceWatchers.findIndex(
            ({ rootDirectory: watched }) =>
                normalizePath(watched) == normalizePath(rootDirectory),
        );

        if (index >= 0) {
            this.logger?.info(
                `${
                    this.preMessageForLogging
                } Will stop watching Bruno workspace '${basename(
                    rootDirectory,
                )}' for changes.`,
            );

            this.brunoWorkspaceWatchers.splice(index, 1)[0].watcher.close();
        }
    }

    public stopWatchingCollection(path: string) {
        if (this.watchers.some(({ rootDirectory }) => path == rootDirectory)) {
            this.logger?.info(
                `${
                    this.preMessageForLogging
                } Will stop watching collection '${basename(
                    path,
                )}' for changes.`,
            );

            const { watcher } = this.watchers.splice(
                this.watchers.findIndex(
                    ({ rootDirectory }) => rootDirectory == path,
                ),
                1,
            )[0];
            watcher.close();
        }
    }

    public subscribeToUpdates(callback: (e: FileChangedEvent) => void) {
        this.fileChangedEmitter.attach(this.fileChangeEmitterContext, callback);
    }

    public dispose() {
        this.fileChangeEmitterContext.done();

        for (const { watcher } of this.watchers
            .splice(0)
            .concat(this.brunoWorkspaceWatchers.splice(0))) {
            watcher.close();
        }

        this.logger?.dispose();
    }

    private isWithinWorkspaceFolders(collectionRootDir: string) {
        return this.workSpaceFolders.some((folder) =>
            normalizePath(collectionRootDir).includes(normalizePath(folder)),
        );
    }
}
