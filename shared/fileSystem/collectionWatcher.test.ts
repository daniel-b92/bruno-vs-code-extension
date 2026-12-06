import { describe, it, expect, afterEach } from "@jest/globals";
import { Evt } from "evt";
import { mkdir, writeFile } from "fs/promises";
import { join } from "path";
import { CollectionWatcher, FileChangedEvent, normalizePath } from "..";
import { useTemporaryDirectories, waitUntil } from "../_testingUtils";

const disposables: { dispose: () => void }[] = [];

afterEach(() => {
    disposables.splice(0).forEach((disposable) => disposable.dispose());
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

        watcher.startWatchingBrunoWorkspace(folder);
        // Gives the watcher time to finish its initial scan.
        await new Promise((resolve) => setTimeout(resolve, 500));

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
        await waitUntil(() =>
            expectedPaths.every((expected) =>
                reportedPaths.some((path) => normalizePath(path) == expected),
            ),
        );
        // Gives events that would be reported wrongly time to arrive.
        await new Promise((resolve) => setTimeout(resolve, 600));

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

        watcher.startWatchingBrunoWorkspace(folder);
        await new Promise((resolve) => setTimeout(resolve, 500));

        await mkdir(join(folder, "environments"));
        await writeFile(join(folder, "environments/dev.yml"), "name: dev\n");

        const expected = normalizePath(join(folder, "environments/dev.yml"));
        await waitUntil(() =>
            reportedPaths.some((path) => normalizePath(path) == expected),
        );
    });

    it("does not report anything after the watcher was stopped", async () => {
        const folder = await createTemporaryDirectory({
            "workspace.yml": "info:\n  type: workspace\n",
        });
        const reportedPaths: string[] = [];
        const watcher = new CollectionWatcher(Evt.create<FileChangedEvent>(), [
            folder,
        ]);
        disposables.push(watcher);
        watcher.subscribeToUpdates(({ path }) => reportedPaths.push(path));

        watcher.startWatchingBrunoWorkspace(folder);
        await new Promise((resolve) => setTimeout(resolve, 500));
        watcher.stopWatchingBrunoWorkspace(folder);

        await writeFile(join(folder, ".env"), "KEY=1\n");
        await new Promise((resolve) => setTimeout(resolve, 800));

        expect(reportedPaths).toEqual([]);
    });
});
