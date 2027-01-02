import { describe, it, expect, afterEach, jest } from "@jest/globals";
import { Evt } from "evt";
import { appendFile, chmod, mkdir, writeFile } from "fs/promises";
import { join } from "path";
import { CollectionWatcher, FileChangedEvent, normalizePath } from "..";
import { useTemporaryDirectories, waitUntil } from "../_testingUtils";
import { getBrunoWorkspacePathKind } from "../fileSystemCache/internal/brunoWorkspaces/brunoWorkspacePaths";

// The events of the watcher usually arrive after ~350 ms (mostly its debounce of 300 ms).
// On Windows under load (e.g. many parallel tests that use the file system), they took up to ~11 s in CI.
const watcherEventTimeoutInMs = 15_000;
// Must exceed the timeouts of all waits within a test (up to three), so that their error messages are shown instead of the generic Jest timeout.
jest.setTimeout(3 * watcherEventTimeoutInMs + 5_000);

const disposables: { dispose: () => void }[] = [];

afterEach(() => {
    disposables.splice(0).forEach((disposable) => disposable.dispose());
});

describe("CollectionWatcher.startWatchingCollection", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("reports a file that is created right after the returned promise resolved", async () => {
        const folder = await createTemporaryDirectory({
            "collection/bruno.json": "{}",
        });
        const collectionRoot = join(folder, "collection");
        const reportedPaths: string[] = [];
        const watcher = new CollectionWatcher(Evt.create<FileChangedEvent>(), [
            folder,
        ]);
        disposables.push(watcher);
        watcher.subscribeToUpdates(({ path }) => reportedPaths.push(path));

        await watcher.startWatchingCollection(collectionRoot);

        // On macOS, the operating system may drop changes from right after the start, so the watcher can't report them reliably.
        if (process.platform == "darwin") {
            await waitUntilChangesAreReported(
                join(collectionRoot, "bruno.json"),
                reportedPaths,
            );
        }

        await writeFile(join(collectionRoot, "request.bru"), "meta {}\n");

        const expected = normalizePath(join(collectionRoot, "request.bru"));
        await waitUntil(
            () => reportedPaths.some((path) => normalizePath(path) == expected),
            watcherEventTimeoutInMs,
        );
    });

    it("resolves the returned promise if the watcher is stopped before it is ready", async () => {
        const folder = await createTemporaryDirectory({
            "collection/bruno.json": "{}",
        });
        const collectionRoot = join(folder, "collection");
        const watcher = new CollectionWatcher(Evt.create<FileChangedEvent>(), [
            folder,
        ]);
        disposables.push(watcher);

        const ready = watcher.startWatchingCollection(collectionRoot);
        watcher.stopWatchingCollection(collectionRoot);

        await ready;
    });

    it("becomes ready and reports changes even if a folder within the collection can't be watched", async () => {
        const folder = await createTemporaryDirectory({
            "collection/bruno.json": "{}",
            "collection/unreadable/request.bru": "meta {}\n",
        });
        const collectionRoot = join(folder, "collection");
        const reportedPaths: string[] = [];
        const watcher = new CollectionWatcher(Evt.create<FileChangedEvent>(), [
            folder,
        ]);
        disposables.push(watcher);
        watcher.subscribeToUpdates(({ path }) => reportedPaths.push(path));

        await withUnreadableFolder(
            join(collectionRoot, "unreadable"),
            async () => {
                await waitUntilResolved(
                    watcher.startWatchingCollection(collectionRoot),
                );
                await waitUntilChangesAreReported(
                    join(collectionRoot, "bruno.json"),
                    reportedPaths,
                );
                await writeFile(
                    join(collectionRoot, "request.bru"),
                    "meta {}\n",
                );

                const expected = normalizePath(
                    join(collectionRoot, "request.bru"),
                );
                await waitUntil(
                    () =>
                        reportedPaths.some(
                            (path) => normalizePath(path) == expected,
                        ),
                    watcherEventTimeoutInMs,
                );
            },
        );
    });
});

describe("CollectionWatcher.startWatchingBrunoWorkspace", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("only reports the files of the Bruno workspace that are relevant, not the ones of its collections", async () => {
        const folder = await createTemporaryDirectory({
            "workspace.yml": "info:\n  type: workspace\n",
            "collections/a/bruno.json": "{}",
            "collections/a/environments/dev.yml": "name: dev\n",
            "collections/a/.env": "A=1\n",
            "environments/dev.yml": "name: dev\n",
            "notes.txt": "x",
        });
        const reportedPaths: string[] = [];
        const emitter = Evt.create<FileChangedEvent>();
        const watcher = new CollectionWatcher(emitter, [folder]);
        disposables.push(watcher);
        watcher.subscribeToUpdates(({ path }) => reportedPaths.push(path));

        await watcher.startWatchingBrunoWorkspace(
            folder,
            isRelevantPathFor(folder),
        );
        await waitUntilChangesAreReported(
            join(folder, "workspace.yml"),
            reportedPaths,
        );

        // The irrelevant files are changed first, so their events (if reported wrongly) arrive no later than the ones of the relevant files.
        await writeFile(join(folder, "collections/a/request.bru"), "meta {}\n");
        await writeFile(join(folder, "collections/a/.env"), "A=2\n");
        await writeFile(
            join(folder, "collections/a/environments/dev.yml"),
            "name: dev2\n",
        );
        await writeFile(join(folder, "notes.txt"), "y");
        await writeFile(join(folder, ".env"), "KEY=1\n");
        await writeFile(join(folder, "environments/dev.yml"), "name: dev2\n");
        await writeFile(join(folder, "environments/prod.yml"), "name: prod\n");
        await writeFile(join(folder, "workspace.yml"), "info:\n  type: x\n");

        const expectedPaths = [
            ".env",
            "environments/dev.yml",
            "environments/prod.yml",
            "workspace.yml",
        ].map((path) => normalizePath(join(folder, path)));
        await waitUntil(
            () =>
                expectedPaths.every((expected) =>
                    reportedPaths.some(
                        (path) => normalizePath(path) == expected,
                    ),
                ),
            watcherEventTimeoutInMs,
        );
        expect(
            [
                ...new Set(reportedPaths.map((path) => normalizePath(path))),
            ].sort(),
        ).toEqual(expectedPaths.sort());
    });

    it("reports the files in an 'environments' folder that is created later", async () => {
        const folder = await createTemporaryDirectory({
            "workspace.yml": "info:\n  type: workspace\n",
        });
        const reportedPaths: string[] = [];
        const watcher = new CollectionWatcher(Evt.create<FileChangedEvent>(), [
            folder,
        ]);
        disposables.push(watcher);
        watcher.subscribeToUpdates(({ path }) => reportedPaths.push(path));

        await watcher.startWatchingBrunoWorkspace(
            folder,
            isRelevantPathFor(folder),
        );
        await waitUntilChangesAreReported(
            join(folder, "workspace.yml"),
            reportedPaths,
        );

        await mkdir(join(folder, "environments"));
        await writeFile(join(folder, "environments/dev.yml"), "name: dev\n");

        const expected = normalizePath(join(folder, "environments/dev.yml"));
        await waitUntil(
            () => reportedPaths.some((path) => normalizePath(path) == expected),
            watcherEventTimeoutInMs,
        );
    });

    it("does not report anything after the watcher was stopped", async () => {
        const folder = await createTemporaryDirectory({
            "workspace.yml": "info:\n  type: workspace\n",
            "other/workspace.yml": "info:\n  type: workspace\n",
        });
        const stoppedFolder = join(folder, "other");
        const reportedPaths: string[] = [];
        const watcher = new CollectionWatcher(Evt.create<FileChangedEvent>(), [
            folder,
        ]);
        disposables.push(watcher);
        watcher.subscribeToUpdates(({ path }) => reportedPaths.push(path));

        await Promise.all([
            watcher.startWatchingBrunoWorkspace(
                folder,
                isRelevantPathFor(folder),
            ),
            watcher.startWatchingBrunoWorkspace(
                stoppedFolder,
                isRelevantPathFor(stoppedFolder),
            ),
        ]);
        await waitUntilChangesAreReported(
            join(folder, "workspace.yml"),
            reportedPaths,
        );
        await waitUntilChangesAreReported(
            join(stoppedFolder, "workspace.yml"),
            reportedPaths,
        );
        watcher.stopWatchingBrunoWorkspace(stoppedFolder);
        // Only events after stopping are relevant. On macOS, changes from shortly before the start may have been reported until now.
        reportedPaths.length = 0;

        // The change in the watched folder is the signal that events of the stopped one would have arrived as well.
        await writeFile(join(stoppedFolder, ".env"), "KEY=1\n");
        await writeFile(join(folder, ".env"), "KEY=1\n");
        const expected = normalizePath(join(folder, ".env"));
        await waitUntil(
            () => reportedPaths.some((path) => normalizePath(path) == expected),
            watcherEventTimeoutInMs,
        );

        // Other paths of the watched folder are allowed, since macOS may also report changes from shortly before the watcher was started
        // (e.g. the creation of `workspace.yml`).
        expect(
            reportedPaths.filter((path) =>
                normalizePath(path).startsWith(normalizePath(stoppedFolder)),
            ),
        ).toEqual([]);
    });

    it("becomes ready and reports changes even if a folder within the Bruno workspace can't be watched", async () => {
        const folder = await createTemporaryDirectory({
            "workspace.yml": "info:\n  type: workspace\n",
            "unreadable/notes.txt": "x",
        });
        const reportedPaths: string[] = [];
        const watcher = new CollectionWatcher(Evt.create<FileChangedEvent>(), [
            folder,
        ]);
        disposables.push(watcher);
        watcher.subscribeToUpdates(({ path }) => reportedPaths.push(path));

        await withUnreadableFolder(join(folder, "unreadable"), async () => {
            await waitUntilResolved(
                watcher.startWatchingBrunoWorkspace(
                    folder,
                    isRelevantPathFor(folder),
                ),
            );
            await waitUntilChangesAreReported(
                join(folder, "workspace.yml"),
                reportedPaths,
            );
            await writeFile(join(folder, ".env"), "KEY=1\n");

            const expected = normalizePath(join(folder, ".env"));
            await waitUntil(
                () =>
                    reportedPaths.some(
                        (path) => normalizePath(path) == expected,
                    ),
                watcherEventTimeoutInMs,
            );
        });
    });
});

function isRelevantPathFor(workspaceRoot: string) {
    return (path: string) =>
        getBrunoWorkspacePathKind(workspaceRoot, path) !== undefined;
}

/**
 * Removes the permissions of the folder while the test runs, so that watching it fails.
 * Has no effect on Windows and when running as root, so that the test then only checks the regular case.
 */
async function withUnreadableFolder(folder: string, test: () => Promise<void>) {
    await chmod(folder, 0o000);

    try {
        await test();
    } finally {
        // Otherwise, the temporary directory can't be removed.
        await chmod(folder, 0o755);
    }
}

/**
 * On macOS, a watcher may need some time after its start until it reports changes, and earlier changes are lost.
 * So this changes the given (watched) file until a change is reported, and removes the paths that were reported so far.
 */
async function waitUntilChangesAreReported(
    watchedFile: string,
    reportedPaths: string[],
) {
    // Must exceed the debounce of the watcher (300 ms), since every change restarts it.
    const changeIntervalInMs = 2_000;
    const expected = normalizePath(watchedFile);
    let lastChange = 0;

    await waitUntil(
        async () => {
            if (reportedPaths.some((path) => normalizePath(path) == expected)) {
                return true;
            }

            if (Date.now() - lastChange > changeIntervalInMs) {
                await appendFile(watchedFile, "\n");
                lastChange = Date.now();
            }

            return false;
        },
        watcherEventTimeoutInMs,
        undefined,
        `changes of '${watchedFile}' are reported`,
    );
    reportedPaths.length = 0;
}

/** Fails with a clear message instead of the generic Jest timeout if the promise never resolves. */
async function waitUntilResolved(promise: Promise<void>) {
    let isResolved = false;
    void promise.then(() => (isResolved = true));

    await waitUntil(
        () => isResolved,
        watcherEventTimeoutInMs,
        undefined,
        "the promise is resolved",
    );
}
