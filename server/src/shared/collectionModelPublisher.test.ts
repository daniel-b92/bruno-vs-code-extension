import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { mkdir, rm, writeFile } from "fs/promises";
import { join } from "path";
import {
    BrunoFileType,
    CollectionFormat,
    CollectionModelChange,
    CollectionModelDidChangeParams,
    CollectionModelSnapshot,
    FileChangeType,
    NonBrunoSpecificItemType,
    normalizePath,
} from "@global_shared";
import {
    minimalBrunoJson,
    useTemporaryDirectories,
    waitUntil,
} from "@global_shared/_testingUtils";
import { CollectionModelPublisher } from "./collectionModelPublisher";
import { HelpersProvider } from "./helpersProvider";

const disposables: { dispose: () => void }[] = [];

afterEach(() => {
    disposables.splice(0).forEach((disposable) => disposable.dispose());
});

describe("CollectionModelPublisher", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("loads the collections and returns them as a snapshot", async () => {
        const { publisher, rootDir } = await createPublisher();

        const snapshot = await publisher.ensureLoaded();

        expect(snapshot.collections).toEqual([
            {
                rootDirectory: rootDir,
                format: CollectionFormat.Bru,
                additionalContextRoots: [],
                items: expect.any(Array),
            },
        ]);
        expect(snapshot.collections[0].items).toEqual(
            expect.arrayContaining([
                { path: rootDir, itemType: NonBrunoSpecificItemType.Directory },
                {
                    path: join(rootDir, "folder"),
                    itemType: NonBrunoSpecificItemType.Directory,
                    sequence: 2,
                    settingsFilePath: join(rootDir, "folder", "folder.bru"),
                },
                {
                    path: join(rootDir, "folder", "request.bru"),
                    itemType: BrunoFileType.RequestFile,
                    sequence: 1,
                    tags: ["smoke"],
                },
                {
                    path: join(rootDir, "environments", "Dev.bru"),
                    itemType: BrunoFileType.EnvironmentFile,
                    extendedEnvironmentName: "Base",
                },
            ]),
        );
    });

    it("publishes the changes of synced paths before returning their revision", async () => {
        const { publisher, rootDir, published } = await createPublisher();
        const snapshot = await publisher.ensureLoaded();
        // The snapshot already covers changes that were published while loading (e.g. late events for the created files on macOS).
        published.length = 0;
        const path = join(rootDir, "new.bru");
        await writeFile(path, getRequestContent(3));

        const { revision } = await publisher.syncPaths({ paths: [path] });

        expect(revision).toBeGreaterThan(snapshot.revision);
        expect(getChanges(published)).toContainEqual({
            kind: "itemChanged",
            collectionRoot: rootDir,
            updateType: FileChangeType.Created,
            item: {
                path,
                itemType: BrunoFileType.RequestFile,
                sequence: 3,
                tags: undefined,
            },
        });
        expect(published.map((params) => params.revision)).toEqual(
            published.map((_, index) => snapshot.revision + index + 1),
        );
        expect(published[published.length - 1].revision).toBe(revision);
    });

    it("publishes changes that are reported by the file watcher", async () => {
        const { publisher, rootDir, published } = await createPublisher();
        await publisher.ensureLoaded();
        const path = join(rootDir, "folder", "request.bru");

        const findModification = () =>
            getItemChangesForPath(published, path).find(
                ({ updateType }) => updateType == FileChangeType.Modified,
            );

        // The watcher may not be ready right after loading, so the file is written until the change is reported.
        let sequence = 5;
        await waitUntil(async () => {
            if (findModification()) {
                return true;
            }

            await writeFile(path, getRequestContent(sequence++));
            await new Promise((resolve) => setTimeout(resolve, 700));
            return false;
        }, 10_000);

        expect(findModification()).toEqual(
            expect.objectContaining({
                changedData: { sequenceChanged: true, tagsChanged: true },
            }),
        );
    }, 15_000);

    it("does not publish modifications of request files that only change data the client does not receive", async () => {
        const { publisher, rootDir, published } = await createPublisher();
        const snapshot = await publisher.ensureLoaded();
        // The snapshot already covers changes that were published while loading (e.g. late events for the created files on macOS).
        published.length = 0;
        const path = join(rootDir, "folder", "request.bru");
        // Same sequence and tags as before, but a new variable reference.
        await writeFile(
            path,
            "meta {\n  name: request\n  type: http\n  seq: 1\n  tags: [\n    smoke\n  ]\n}\n\nget {\n  url: {{host}}/path\n}\n",
        );

        const { revision } = await publisher.syncPaths({ paths: [path] });

        expect(getItemChangesForPath(published, path)).toEqual([]);
        // Only published changes increase the revision.
        expect(revision).toBe(snapshot.revision + published.length);
    });

    it("publishes a deletion for an item that was created and deleted within one batch", async () => {
        const { publisher, itemProvider, rootDir, published } =
            await createPublisher();
        await publisher.ensureLoaded();
        const path = join(rootDir, "new.bru");

        await writeFile(path, getRequestContent(3));
        await itemProvider.syncPaths([path]);
        await rm(path);
        await publisher.syncPaths({ paths: [path] });

        expect(
            getItemChangesForPath(published, path).map(
                ({ updateType }) => updateType,
            ),
        ).toEqual([FileChangeType.Deleted]);
    });

    it("publishes the removal of a collection", async () => {
        const { publisher, rootDir, published } = await createPublisher();
        await publisher.ensureLoaded();
        await rm(join(rootDir, "bruno.json"));

        await publisher.syncPaths({ paths: [join(rootDir, "bruno.json")] });

        expect(getChanges(published)).toContainEqual({
            kind: "collectionRemoved",
            rootDirectory: rootDir,
        });
    });

    it("publishes changed additional context roots", async () => {
        const { publisher, rootDir, published } = await createPublisher();
        await publisher.ensureLoaded();
        const rootFile = join(rootDir, "bruno.json");
        await writeFile(
            rootFile,
            JSON.stringify({
                type: "collection",
                scripts: { additionalContextRoots: ["./shared"] },
            }),
        );

        await publisher.syncPaths({ paths: [rootFile] });

        expect(getChanges(published)).toContainEqual({
            kind: "contextRootsChanged",
            rootDirectory: rootDir,
            additionalContextRoots: [join(rootDir, "shared")],
        });
    });

    it("reloads the collections on a refresh", async () => {
        const { publisher, workspace, onRefreshed } = await createPublisher();
        await publisher.ensureLoaded();
        const newRoot = join(workspace, "added");
        await mkdir(newRoot);
        await writeFile(join(newRoot, "bruno.json"), minimalBrunoJson);
        await writeFile(join(newRoot, "request.bru"), getRequestContent(1));

        const snapshot = await publisher.refresh();

        expect(getRootDirectories(snapshot)).toContain(normalizePath(newRoot));
        expect(onRefreshed).toHaveBeenCalledTimes(1);
    });

    it("answers requests that arrive during a refresh with the reloaded collections", async () => {
        const { publisher } = await createPublisher();
        await publisher.ensureLoaded();

        const [first, second, third] = await Promise.all([
            publisher.refresh(),
            publisher.ensureLoaded(),
            publisher.refresh(),
        ]);

        expect(getRootDirectories(second)).toEqual(getRootDirectories(first));
        expect(getRootDirectories(third)).toEqual(getRootDirectories(first));
        expect(getRootDirectories(first)).toHaveLength(1);
    });

    async function createPublisher() {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/environments/Dev.bru": "extends: Base\n",
            "collection/folder/folder.bru":
                "meta {\n  name: folder\n  seq: 2\n}\n",
            "collection/folder/request.bru":
                "meta {\n  name: request\n  type: http\n  seq: 1\n  tags: [\n    smoke\n  ]\n}\n",
        });
        const helpersProvider = new HelpersProvider([workspace], (load) =>
            load(),
        );
        const published: CollectionModelDidChangeParams[] = [];
        const onRefreshed = jest.fn();
        const itemProvider = helpersProvider.getItemProvider();
        const publisher = new CollectionModelPublisher(itemProvider, {
            publishChanges: (params) => published.push(params),
            onRefreshed,
        });
        disposables.push(publisher, helpersProvider);

        return {
            publisher,
            itemProvider,
            workspace,
            // The root directories of collections have a trailing separator.
            rootDir: normalizePath(join(workspace, "collection")),
            published,
            onRefreshed,
        };
    }
});

function getRequestContent(sequence: number) {
    return `meta {\n  name: request\n  type: http\n  seq: ${sequence}\n}\n`;
}

function getChanges(
    published: CollectionModelDidChangeParams[],
): CollectionModelChange[] {
    return published.flatMap(({ changes }) => changes);
}

/**
 * Use this instead of checking all changes if the test expects no others, since macOS may also report files that were created shortly before
 * the watcher was started (e.g. the environment file).
 */
function getItemChangesForPath(
    published: CollectionModelDidChangeParams[],
    path: string,
) {
    return getChanges(published).flatMap((change) =>
        change.kind == "itemChanged" && change.item.path == path
            ? [change]
            : [],
    );
}

function getRootDirectories(snapshot: CollectionModelSnapshot) {
    return snapshot.collections.map(({ rootDirectory }) => rootDirectory);
}
