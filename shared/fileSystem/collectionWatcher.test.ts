import { describe, it, expect, afterEach, jest } from "@jest/globals";
import { Evt } from "evt";
import { mkdir, writeFile } from "fs/promises";
import { join } from "path";
import { CollectionWatcher, FileChangedEvent, normalizePath } from "..";
import { useTemporaryDirectories, waitUntil } from "../_testingUtils";
import { getBrunoWorkspacePathKind } from "../fileSystemCache/internal/brunoWorkspaces/brunoWorkspacePaths";

// The events of the watcher usually arrive after ~350 ms (mostly its debounce of 300 ms).
// On Windows under load (e.g. many parallel tests that use the file system), they took up to ~11 s in CI.
const watcherEventTimeoutInMs = 15_000;
// Must exceed the timeout for waiting, so that its error message is shown instead of the generic Jest timeout.
jest.setTimeout(20_000);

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
        watcher.stopWatchingBrunoWorkspace(stoppedFolder);

        // The change in the watched folder is the signal that events of the stopped one would have arrived as well.
        await writeFile(join(stoppedFolder, ".env"), "KEY=1\n");
        await writeFile(join(folder, ".env"), "KEY=1\n");
        await waitUntil(
            () => reportedPaths.length > 0,
            watcherEventTimeoutInMs,
        );

        expect(reportedPaths.map((path) => normalizePath(path))).toEqual([
            normalizePath(join(folder, ".env")),
        ]);
    });
});

function isRelevantPathFor(workspaceRoot: string) {
    return (path: string) =>
        getBrunoWorkspacePathKind(workspaceRoot, path) !== undefined;
}
