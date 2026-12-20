import { afterEach, describe, expect, it } from "@jest/globals";
import { mkdir, rename, rm, writeFile } from "fs/promises";
import { join } from "path";
import {
    CollectionModelMethod,
    CollectionModelMirror,
    CollectionModelSyncPathsParams,
    normalizePath,
} from "@global_shared";
import {
    minimalBrunoJson,
    useTemporaryDirectories,
    waitUntil,
} from "@global_shared/_testingUtils";
import { CollectionModelPublisher } from "./collectionModelPublisher";
import { HelpersProvider } from "./helpersProvider";
import { mapToCollectionDto } from "./mapToCollectionModelDtos";

const disposables: { dispose: () => void }[] = [];

afterEach(() => {
    disposables.splice(0).forEach((disposable) => disposable.dispose());
});

describe("CollectionModelMirror connected to CollectionModelPublisher", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("has the same state as the server after files have been changed and synced", async () => {
        const { mirror, getServerState, getMirrorState, rootDir } =
            await createConnectedMirror();
        await mirror.ensureCacheIsLoaded();
        expect(getMirrorState()).toEqual(getServerState());

        const folder = join(rootDir, "folder");
        const added = join(rootDir, "added");
        await mkdir(added);
        await writeFile(join(added, "new.bru"), getRequestContent(3));
        await mirror.syncPaths([added]);
        expect(getMirrorState()).toEqual(getServerState());
        expect(
            mirror.getRegisteredItemAndCollection(join(added, "new.bru")),
        ).toBeDefined();

        await writeFile(join(folder, "request.bru"), getRequestContent(7));
        await mirror.syncPaths([join(folder, "request.bru")]);
        expect(getMirrorState()).toEqual(getServerState());

        const renamed = join(rootDir, "renamed");
        await rename(folder, renamed);
        await mirror.syncPaths([folder, renamed]);
        expect(getMirrorState()).toEqual(getServerState());

        await rm(added, { recursive: true });
        await mirror.syncPaths([added]);
        expect(getMirrorState()).toEqual(getServerState());

        await rm(join(rootDir, "bruno.json"));
        await mirror.syncPaths([join(rootDir, "bruno.json")]);
        expect(getMirrorState()).toEqual([]);
    });

    it("receives the changes that the file watcher of the server reports", async () => {
        const { mirror, getServerState, getMirrorState, rootDir } =
            await createConnectedMirror();
        await mirror.ensureCacheIsLoaded();
        const path = join(rootDir, "new.bru");

        // The watcher may not be ready right after loading, so the file is written until the change arrives.
        let sequence = 5;
        await waitUntil(async () => {
            if (mirror.getRegisteredItemAndCollection(path)) {
                return true;
            }

            await writeFile(path, getRequestContent(sequence++));
            await new Promise((resolve) => setTimeout(resolve, 700));
            return false;
        }, 10_000);

        await waitUntil(
            () =>
                JSON.stringify(getMirrorState()) ==
                JSON.stringify(getServerState()),
        );
    }, 15_000);

    async function createConnectedMirror() {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/environments/Dev.bru": "extends: Base\n",
            "collection/folder/folder.bru":
                "meta {\n  name: folder\n  seq: 2\n}\n",
            "collection/folder/request.bru": getRequestContent(1),
        });
        const helpersProvider = new HelpersProvider([workspace], (load) =>
            load(),
        );
        const itemProvider = helpersProvider.getItemProvider();
        const publisher = new CollectionModelPublisher(itemProvider, {
            // The messages are serialized, like they are for the LSP connection.
            publishChanges: (params) => mirror.handleDidChange(copy(params)),
            onRefreshed: () => {},
        });
        const mirror = new CollectionModelMirror({
            workspaceFolders: [workspace],
            sendRequest: async <R>(
                method: CollectionModelMethod,
                params?: object,
            ) =>
                copy(
                    method == CollectionModelMethod.SyncPaths
                        ? await publisher.syncPaths(
                              params as CollectionModelSyncPathsParams,
                          )
                        : method == CollectionModelMethod.Refresh
                          ? await publisher.refresh()
                          : await publisher.ensureLoaded(),
                ) as R,
        });
        disposables.push(mirror, publisher, helpersProvider);

        return {
            mirror,
            rootDir: normalizePath(join(workspace, "collection")),
            getServerState: () =>
                sortState(
                    itemProvider
                        .getRegisteredCollections()
                        .map(mapToCollectionDto),
                ),
            // The mirrored items contain everything that the DTOs are built from.
            getMirrorState: () =>
                sortState(
                    mirror.getRegisteredCollections().map(mapToCollectionDto),
                ),
        };
    }
});

function copy<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}

function sortState(collections: ReturnType<typeof mapToCollectionDto>[]) {
    return copy(collections).map((collection) => ({
        ...collection,
        items: collection.items.sort((a, b) => a.path.localeCompare(b.path)),
    }));
}

function getRequestContent(sequence: number) {
    return `meta {\n  name: request\n  type: http\n  seq: ${sequence}\n}\n`;
}
