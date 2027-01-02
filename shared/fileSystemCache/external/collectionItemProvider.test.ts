import { describe, it, expect, afterEach, jest } from "@jest/globals";
import { mkdir, rm, writeFile } from "fs/promises";
import { Evt } from "evt";
import { basename, join, sep } from "path";
import {
    AdditionalCollectionDataProviderType,
    BrunoAppFile,
    BrunoEnvironmentFile,
    BrunoFileType,
    BrunoRequestFile,
    Collection,
    CollectionDirectory,
    CollectionFormat,
    CollectionItem,
    CollectionItemProvider,
    CollectionWatcher,
    FileChangedEvent,
    FileChangeType,
    Logger,
    NonBrunoSpecificItemType,
    normalizePath,
} from "../..";
import {
    minimalBrunoJson,
    useTemporaryDirectories,
    waitUntil,
} from "../../_testingUtils";

const disposables: { dispose: () => void }[] = [];

afterEach(() => {
    disposables.splice(0).forEach((disposable) => disposable.dispose());
});

describe("CollectionItemProvider.refreshCache", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("registers bru and yaml collections with their items", async () => {
        const workspace = await createWorkspace();
        const provider = createProvider(workspace);

        await provider.refreshCache();

        expect(getRegisteredCollectionNames(provider)).toEqual([
            "bruCollection (Bru)",
            "yamlCollection (Yaml)",
        ]);

        const yamlRoot = join(workspace, "yamlCollection");
        const collection = provider
            .getRegisteredCollections()
            .find(
                (collection) =>
                    basename(collection.getRootDirectory()) == "yamlCollection",
            )!;
        const getItem = (relativePath: string) =>
            collection.getStoredDataForPath(join(yamlRoot, relativePath))?.item;

        expect(getItem("opencollection.yml")?.getItemType()).toBe(
            BrunoFileType.CollectionSettingsFile,
        );
        expect(getItem("Folder1")).toBeInstanceOf(CollectionDirectory);
        expect((getItem("Folder1") as CollectionDirectory).getSequence()).toBe(
            2,
        );
        expect(getItem("Folder1/folder.yml")?.getItemType()).toBe(
            BrunoFileType.FolderSettingsFile,
        );
        expect(getItem("Folder1/request.yml")).toBeInstanceOf(BrunoRequestFile);
        expect(
            (getItem("Folder1/request.yml") as BrunoRequestFile).getSequence(),
        ).toBe(1);
        expect(getItem("Folder1/app.yml")?.getItemType()).toBe(
            BrunoFileType.AppFile,
        );
        expect(getItem("environments/Dev.yml")).toBeInstanceOf(
            BrunoEnvironmentFile,
        );
        expect(getItem("notes.yml")?.getItemType()).toBe(
            NonBrunoSpecificItemType.OtherFileType,
        );
        expect(
            collection.getEnvironments().map((e) => e.environmentName),
        ).toEqual(["Dev"]);
    });

    async function createWorkspace() {
        return await createTemporaryDirectory({
            "bruCollection/bruno.json": minimalBrunoJson,
            "bruCollection/request.bru":
                "meta {\n  name: request\n  type: http\n  seq: 1\n}\n",
            "yamlCollection/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: yaml\n",
            "yamlCollection/Folder1/folder.yml":
                "info:\n  name: Folder1\n  type: folder\n  seq: 2\n",
            "yamlCollection/Folder1/request.yml":
                "info:\n  name: request\n  type: http\n  seq: 1\n",
            "yamlCollection/Folder1/app.yml":
                "info:\n  name: app\n  type: app\n  seq: 2\ncode: x\n",
            "yamlCollection/environments/Dev.yml": "name: Dev\nvariables: []\n",
            "yamlCollection/notes.yml": "foo: bar\n",
        });
    }

    function getRegisteredCollectionNames(
        provider: CollectionItemProvider<undefined>,
    ) {
        return provider
            .getRegisteredCollections()
            .map(
                (collection) =>
                    `${basename(collection.getRootDirectory())} (${collection.getFormat() as CollectionFormat})`,
            )
            .sort();
    }
});

describe("CollectionItemProvider.ensureCacheIsLoaded", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("does not load anything before it is called", async () => {
        const workspace = await createWorkspace();
        const { provider, getNumberOfLoads } =
            createProviderWithLoadCounter(workspace);

        expect(provider.getRegisteredCollections()).toHaveLength(0);
        expect(getNumberOfLoads()).toBe(0);
    });

    it("only loads the cache once for concurrent and later calls", async () => {
        const workspace = await createWorkspace();
        const { provider, getNumberOfLoads } =
            createProviderWithLoadCounter(workspace);

        const firstLoad = provider.ensureCacheIsLoaded();
        const secondLoad = provider.ensureCacheIsLoaded();
        expect(secondLoad).toBe(firstLoad);

        await Promise.all([firstLoad, secondLoad]);
        await provider.ensureCacheIsLoaded();

        expect(getNumberOfLoads()).toBe(1);
        expect(provider.getRegisteredCollections()).toHaveLength(1);
    });

    it("runs the initial load via the given wrapper", async () => {
        const workspace = await createWorkspace();
        let wrapperCalls = 0;
        const { provider } = createProviderWithLoadCounter(workspace, {
            runInitialCacheLoad: async (load) => {
                wrapperCalls++;
                await load();
            },
        });

        await provider.ensureCacheIsLoaded();
        await provider.refreshCache();

        expect(wrapperCalls).toBe(1);
    });

    it("lets the initial load be retried after it failed", async () => {
        const workspace = await createWorkspace();
        let shouldFail = true;
        const { provider } = createProviderWithLoadCounter(workspace, {
            runInitialCacheLoad: async (load) => {
                if (shouldFail) {
                    throw new Error("Loading failed");
                }
                await load();
            },
        });

        await expect(provider.ensureCacheIsLoaded()).rejects.toThrow(
            "Loading failed",
        );

        shouldFail = false;
        await provider.ensureCacheIsLoaded();

        expect(provider.getRegisteredCollections()).toHaveLength(1);
    });

    it("treats a refresh before the first lazy load as initial load", async () => {
        const workspace = await createWorkspace();
        const { provider, getNumberOfLoads } =
            createProviderWithLoadCounter(workspace);

        await Promise.all([
            provider.refreshCache(),
            provider.ensureCacheIsLoaded(),
        ]);

        expect(getNumberOfLoads()).toBe(1);
    });

    it("waits for a running initial load before an explicit refresh starts", async () => {
        const workspace = await createWorkspace();
        const loadsWhenInitialLoadFinished: number[] = [];
        const { provider, getNumberOfLoads } = createProviderWithLoadCounter(
            workspace,
            {
                runInitialCacheLoad: async (load) => {
                    await load();
                    loadsWhenInitialLoadFinished.push(getNumberOfLoads());
                },
            },
        );

        await Promise.all([
            provider.ensureCacheIsLoaded(),
            provider.refreshCache(),
        ]);

        expect(loadsWhenInitialLoadFinished).toEqual([1]);
        expect(getNumberOfLoads()).toBe(2);
    });

    it("calls subscribers of the initial load once, without triggering the load", async () => {
        const workspace = await createWorkspace();
        const { provider, getNumberOfLoads } =
            createProviderWithLoadCounter(workspace);
        let calls = 0;
        let collectionsOnCall = 0;
        provider.subscribeToInitialCacheLoad(() => {
            calls++;
            collectionsOnCall = provider.getRegisteredCollections().length;
        });

        expect(calls).toBe(0);
        expect(getNumberOfLoads()).toBe(0);

        await provider.ensureCacheIsLoaded();
        await provider.refreshCache();

        expect(calls).toBe(1);
        expect(collectionsOnCall).toBe(1);
    });

    it("immediately calls subscribers of the initial load if it already finished", async () => {
        const workspace = await createWorkspace();
        const { provider } = createProviderWithLoadCounter(workspace);
        await provider.ensureCacheIsLoaded();

        let calls = 0;
        provider.subscribeToInitialCacheLoad(() => calls++);

        expect(calls).toBe(1);
    });

    it("reads the items of a collection only after its watcher is ready, so that files created in between are not missed", async () => {
        const workspace = await createWorkspace();
        const collectionWatcher = new CollectionWatcher(
            Evt.create<FileChangedEvent>(),
            [workspace],
        );
        const startWatching =
            collectionWatcher.startWatchingCollection.bind(collectionWatcher);
        let markWatcherAsReady = () => {};
        const watcherReady = new Promise<void>(
            (resolve) => (markWatcherAsReady = resolve),
        );
        const startWatchingSpy = jest
            .spyOn(collectionWatcher, "startWatchingCollection")
            .mockImplementation(async (rootDirectory) => {
                await startWatching(rootDirectory);
                await watcherReady;
            });
        const provider = createProvider(workspace, undefined, {
            collectionWatcher,
        });

        const load = provider.ensureCacheIsLoaded();
        await waitUntil(() => startWatchingSpy.mock.calls.length > 0);
        const addedFile = join(workspace, "bruCollection", "added.bru");
        await writeFile(
            addedFile,
            "meta {\n  name: added\n  type: http\n  seq: 2\n}\n",
        );
        markWatcherAsReady();
        await load;

        expect(
            provider.getRegisteredItemAndCollection(addedFile),
        ).toBeDefined();
    });

    async function createWorkspace() {
        return await createTemporaryDirectory({
            "bruCollection/bruno.json": minimalBrunoJson,
            "bruCollection/request.bru":
                "meta {\n  name: request\n  type: http\n  seq: 1\n}\n",
        });
    }
});

describe("CollectionItemProvider: changes of the root data while the watcher gets ready", () => {
    const createTemporaryDirectory = useTemporaryDirectories();
    const requestContent =
        "meta {\n  name: request\n  type: http\n  seq: 1\n}\n";

    it.each<{
        format: CollectionFormat;
        files: Record<string, string>;
        rootFile: string;
        changedContent: string;
    }>([
        {
            format: CollectionFormat.Bru,
            files: {
                "collection/bruno.json": minimalBrunoJson,
                "collection/request.bru": requestContent,
            },
            rootFile: "bruno.json",
            changedContent: JSON.stringify({
                type: "collection",
                scripts: { additionalContextRoots: ["./shared"] },
            }),
        },
        {
            format: CollectionFormat.Yaml,
            files: {
                "collection/opencollection.yml":
                    "opencollection: 1.0.0\ninfo:\n  name: yaml\n",
            },
            rootFile: "opencollection.yml",
            changedContent: [
                "opencollection: 1.0.0",
                "info:",
                "  name: yaml",
                "extensions:",
                "  bruno:",
                "    scripts:",
                "      additionalContextRoots:",
                '        - "./shared"',
                "",
            ].join("\n"),
        },
    ])(
        "applies a changed root file of a $format collection",
        async ({ files, rootFile, changedContent }) => {
            const workspace = await createTemporaryDirectory(files);
            const rootDir = join(workspace, "collection");

            const { provider, contextRootsChanged } =
                await loadWithUnreportedChanges(
                    workspace,
                    "startWatchingCollection",
                    () => writeFile(join(rootDir, rootFile), changedContent),
                );

            expect(
                provider
                    .getRegisteredCollections()[0]
                    .getAdditionalContextRoots(),
            ).toEqual([join(rootDir, "shared")]);
            expect(contextRootsChanged).toHaveBeenCalledTimes(1);
        },
    );

    it.each([
        {
            change: "created",
            initial: undefined,
            updated: "CREATED=1\n",
            expectedKeys: ["CREATED"],
        },
        {
            change: "modified",
            initial: "OLD=1\n",
            updated: "NEW=1\n",
            expectedKeys: ["NEW"],
        },
        {
            change: "deleted",
            initial: "OLD=1\n",
            updated: undefined,
            expectedKeys: undefined,
        },
    ])(
        "applies a $change '.env' file of a collection",
        async ({ initial, updated, expectedKeys }) => {
            const workspace = await createTemporaryDirectory({
                "collection/bruno.json": minimalBrunoJson,
                "collection/request.bru": requestContent,
                ...(initial === undefined
                    ? {}
                    : { "collection/.env": initial }),
            });
            const envFile = join(workspace, "collection", ".env");

            const { provider } = await loadWithUnreportedChanges(
                workspace,
                "startWatchingCollection",
                () =>
                    updated === undefined
                        ? rm(envFile)
                        : writeFile(envFile, updated),
            );

            expect(
                provider
                    .getRegisteredCollections()[0]
                    .getProcessEnvFile()
                    ?.variables.map(({ key }) => key),
            ).toEqual(expectedKeys);
        },
    );

    it("applies created root folder settings of a collection", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/request.bru": requestContent,
        });
        const rootDir = join(workspace, "collection");
        const settingsFile = join(rootDir, "collection.bru");

        const { provider, notifications } = await loadWithUnreportedChanges(
            workspace,
            "startWatchingCollection",
            () =>
                writeFile(settingsFile, "vars:pre-request {\n  added: 1\n}\n"),
        );

        expect(
            normalizePath(
                getRegisteredFolder(
                    provider,
                    rootDir,
                ).getSettingsFilePath() as string,
            ),
        ).toBe(normalizePath(settingsFile));
        expect(notifications.map(({ path }) => normalizePath(path))).toEqual([
            normalizePath(rootDir),
        ]);
    });

    it("does not send notifications if the root data did not change", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/collection.bru": "vars:pre-request {\n  a: 1\n}\n",
            "collection/request.bru": requestContent,
        });

        const { notifications, contextRootsChanged } =
            await loadWithUnreportedChanges(
                workspace,
                "startWatchingCollection",
                async () => {},
            );

        expect(notifications).toEqual([]);
        expect(contextRootsChanged).not.toHaveBeenCalled();
    });

    it("unregisters a collection if its root file was deleted", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/request.bru": requestContent,
        });

        const { provider } = await loadWithUnreportedChanges(
            workspace,
            "startWatchingCollection",
            () => rm(join(workspace, "collection", "bruno.json")),
        );

        expect(provider.getRegisteredCollections()).toEqual([]);
    });

    it("applies a changed 'workspace.yml' of a Bruno workspace", async () => {
        const workspace = await createTemporaryDirectory({
            "workspace.yml": brunoWorkspaceContent("old"),
            "collection/bruno.json": minimalBrunoJson,
            "collection/request.bru": requestContent,
        });

        const { provider } = await loadWithUnreportedChanges(
            workspace,
            "startWatchingBrunoWorkspace",
            () =>
                writeFile(
                    join(workspace, "workspace.yml"),
                    brunoWorkspaceContent("new", "collection"),
                ),
        );

        const [brunoWorkspace] = provider.getBrunoWorkspaces();
        expect(brunoWorkspace.getName()).toBe("new");
        expect(provider.getRegisteredCollections()[0].getBrunoWorkspace()).toBe(
            brunoWorkspace,
        );
    });

    it("unregisters a Bruno workspace if its 'workspace.yml' was deleted", async () => {
        const workspace = await createTemporaryDirectory({
            "workspace.yml": brunoWorkspaceContent("deleted"),
        });

        const { provider } = await loadWithUnreportedChanges(
            workspace,
            "startWatchingBrunoWorkspace",
            () => rm(join(workspace, "workspace.yml")),
        );

        expect(provider.getBrunoWorkspaces()).toEqual([]);
    });

    /**
     * Loads the cache and applies the changes while the load waits for the watcher.
     * The watcher is not started, so the changes are not reported, like changes during its initial scan.
     */
    async function loadWithUnreportedChanges(
        workspace: string,
        watchMethod: "startWatchingCollection" | "startWatchingBrunoWorkspace",
        applyChanges: () => Promise<unknown>,
    ) {
        const collectionWatcher = new CollectionWatcher(
            Evt.create<FileChangedEvent>(),
            [workspace],
        );
        let markWatcherAsReady = () => {};
        const watcherReady = new Promise<void>(
            (resolve) => (markWatcherAsReady = resolve),
        );
        const startWatchingSpy = jest
            .spyOn(collectionWatcher, watchMethod)
            .mockReturnValue(watcherReady);
        const provider = createProvider(workspace, undefined, {
            collectionWatcher,
        });
        const notifications = recordNotifications(provider);
        const contextRootsChanged = jest.fn();
        provider.subscribeToAdditionalContextRootChanges(contextRootsChanged);

        const load = provider.ensureCacheIsLoaded();
        await waitUntil(() => startWatchingSpy.mock.calls.length > 0);
        await applyChanges();
        markWatcherAsReady();
        await load;
        provider.flushPendingNotifications();

        return { provider, notifications, contextRootsChanged };
    }

    function brunoWorkspaceContent(name: string, collectionPath?: string) {
        return [
            "opencollection: 1.0.0",
            "info:",
            `  name: ${name}`,
            "  type: workspace",
            "collections:",
            ...(collectionPath
                ? [`  - name: collection`, `    path: "${collectionPath}"`]
                : []),
            "",
        ].join("\n");
    }
});

describe("CollectionItemProvider: modification of a collection root file", () => {
    const createTemporaryDirectory = useTemporaryDirectories();
    it("updates the additional context roots when 'bruno.json' of a bru collection is modified", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/request.bru":
                "meta {\n  name: request\n  type: http\n  seq: 1\n}\n",
        });
        const rootDir = join(workspace, "collection");
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter);
        await provider.refreshCache();
        const collection = provider.getRegisteredCollections()[0];

        expect(collection.getAdditionalContextRoots()).toEqual([]);

        const rootFilePath = join(rootDir, "bruno.json");
        await writeFile(
            rootFilePath,
            JSON.stringify({
                type: "collection",
                scripts: { additionalContextRoots: ["./shared"] },
            }),
        );
        fileChangedEmitter.post({
            path: rootFilePath,
            changeType: FileChangeType.Modified,
        });

        await waitUntil(
            () => collection.getAdditionalContextRoots().length > 0,
        );
        expect(collection.getAdditionalContextRoots()).toEqual([
            join(rootDir, "shared"),
        ]);
    });

    it("returns context roots that only differ in their spelling once, in the spelling that was found first", async () => {
        const requestContent =
            "meta {\n  name: request\n  type: http\n  seq: 1\n}\n";
        const workspace = await createTemporaryDirectory({
            "colA/bruno.json": minimalBrunoJson,
            "colA/request.bru": requestContent,
            "colB/bruno.json": minimalBrunoJson,
            "colB/request.bru": requestContent,
            "colC/bruno.json": minimalBrunoJson,
            "colC/request.bru": requestContent,
        });
        const provider = createProvider(workspace);
        await provider.refreshCache();
        // The roots are assigned in registration order, since the order in which the collections are found is not deterministic.
        const [first, second, third] = getCollectionsByName(
            provider,
            provider
                .getRegisteredCollections()
                .map((collection) => basename(collection.getRootDirectory())),
        );
        const shared = join(workspace, "shared");
        first.setAdditionalContextRoots([shared, join(workspace, "other")]);
        second.setAdditionalContextRoots([`${shared}${sep}`]);
        third.setAdditionalContextRoots([shared]);

        expect(provider.getUniqueAdditionalContextRoots()).toEqual([
            shared,
            join(workspace, "other"),
        ]);
    });

    it("finds the collections that use exactly the given folder as a context root, regardless of the spelling", async () => {
        const requestContent =
            "meta {\n  name: request\n  type: http\n  seq: 1\n}\n";
        const workspace = await createTemporaryDirectory({
            "colA/bruno.json": minimalBrunoJson,
            "colA/request.bru": requestContent,
            "colB/bruno.json": minimalBrunoJson,
            "colB/request.bru": requestContent,
            "colC/bruno.json": minimalBrunoJson,
            "colC/request.bru": requestContent,
            "colD/bruno.json": minimalBrunoJson,
            "colD/request.bru": requestContent,
        });
        const provider = createProvider(workspace);
        await provider.refreshCache();
        const [colA, colB, colC, colD] = getCollectionsByName(provider, [
            "colA",
            "colB",
            "colC",
            "colD",
        ]);
        const shared = join(workspace, "shared");
        colA.setAdditionalContextRoots([shared]);
        colB.setAdditionalContextRoots([`${shared}${sep}`]);
        // Roots above or below the folder are not an exact match.
        colC.setAdditionalContextRoots([join(shared, "nested")]);
        colD.setAdditionalContextRoots([workspace]);

        expect(
            provider
                .getCollectionsUsingAdditionalContextRoot(shared)
                .map((collection) => basename(collection.getRootDirectory()))
                .sort(),
        ).toEqual(["colA", "colB"]);
        expect(
            provider.getCollectionsUsingAdditionalContextRoot(
                join(workspace, "missing"),
            ),
        ).toEqual([]);
    });

    it("notifies subscribers only when the additional context roots of a collection actually change", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/request.bru":
                "meta {\n  name: request\n  type: http\n  seq: 1\n}\n",
        });
        const rootFilePath = join(workspace, "collection", "bruno.json");
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter);
        await provider.refreshCache();
        const callback = jest.fn();
        provider.subscribeToAdditionalContextRootChanges(callback);

        // Modification without a change of the context roots.
        await writeFile(
            rootFilePath,
            JSON.stringify({ type: "collection", name: "collection" }),
        );
        fileChangedEmitter.post({
            path: rootFilePath,
            changeType: FileChangeType.Modified,
        });
        await new Promise((resolve) => setTimeout(resolve, 200));
        expect(callback).not.toHaveBeenCalled();

        await writeFile(
            rootFilePath,
            JSON.stringify({
                type: "collection",
                scripts: { additionalContextRoots: ["./shared"] },
            }),
        );
        fileChangedEmitter.post({
            path: rootFilePath,
            changeType: FileChangeType.Modified,
        });

        await waitUntil(() => callback.mock.calls.length > 0);
        expect(callback).toHaveBeenCalledTimes(1);
    });

    it("updates the additional context roots when 'opencollection.yml' of a yaml collection is modified", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: yaml\n",
            "collection/request.yml":
                "info:\n  name: request\n  type: http\n  seq: 1\n",
        });
        const rootDir = join(workspace, "collection");
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter);
        await provider.refreshCache();
        const collection = provider.getRegisteredCollections()[0];

        expect(collection.getFormat()).toBe(CollectionFormat.Yaml);
        expect(collection.getAdditionalContextRoots()).toEqual([]);

        const notifiedPaths: string[] = [];
        provider.subscribeToUpdates((notifications) =>
            notifications.forEach(({ data: { item } }) =>
                notifiedPaths.push(item.getPath()),
            ),
        );

        const rootFilePath = join(rootDir, "opencollection.yml");
        await writeFile(
            rootFilePath,
            [
                "opencollection: 1.0.0",
                "info:",
                "  name: yaml",
                "extensions:",
                "  bruno:",
                "    scripts:",
                "      additionalContextRoots:",
                '        - "./shared"',
                "",
            ].join("\n"),
        );
        fileChangedEmitter.post({
            path: rootFilePath,
            changeType: FileChangeType.Modified,
        });

        await waitUntil(
            () => collection.getAdditionalContextRoots().length > 0,
        );
        expect(collection.getAdditionalContextRoots()).toEqual([
            join(rootDir, "shared"),
        ]);

        // In the yaml format, the root file is also the collection settings file. So the root directory item gets updated, too.
        await waitUntil(() => notifiedPaths.length > 0);
        expect(notifiedPaths.map((path) => normalizePath(path))).toEqual([
            normalizePath(rootDir),
        ]);
    });

    it("updates the cached sequence of a bru app file when it is modified", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/request.bru":
                "meta {\n  name: request\n  type: http\n  seq: 1\n}\n",
            "collection/app.bru":
                "meta {\n  name: app\n  type: app\n  seq: 2\n}\n",
        });
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter);
        await provider.refreshCache();
        const collection = provider.getRegisteredCollections()[0];
        const filePath = join(workspace, "collection/app.bru");
        const getSequence = () =>
            (
                collection.getStoredDataForPath(filePath)?.item as BrunoAppFile
            ).getSequence();

        expect(getSequence()).toBe(2);

        await writeFile(
            filePath,
            "meta {\n  name: app\n  type: app\n  seq: 5\n}\n",
        );
        fileChangedEmitter.post({
            path: filePath,
            changeType: FileChangeType.Modified,
        });

        await waitUntil(() => getSequence() == 5);
        expect(getSequence()).toBe(5);
    });

    it("recognizes a bru file as request file after it was edited from invalid to valid", async () => {
        await expectFileTypeChangeToBeHandled({
            files: {
                "collection/bruno.json": minimalBrunoJson,
                // A Bru collection is only recognized if it contains at least one valid request file.
                "collection/other.bru":
                    "meta {\n  name: other\n  type: http\n  seq: 2\n}\n",
                "collection/req.bru": "",
            },
            relativePath: "collection/req.bru",
            validContent: "meta {\n  name: req\n  type: http\n  seq: 1\n}\n",
        });
    });

    it("recognizes a yaml file as request file after it was edited from invalid to valid", async () => {
        await expectFileTypeChangeToBeHandled({
            files: {
                "collection/opencollection.yml":
                    "opencollection: 1.0.0\ninfo:\n  name: yaml\n",
                "collection/req.yml": "foo: bar\n",
            },
            relativePath: "collection/req.yml",
            validContent: "info:\n  name: req\n  type: http\n  seq: 1\n",
        });
    });

    async function expectFileTypeChangeToBeHandled(params: {
        files: Record<string, string>;
        relativePath: string;
        validContent: string;
    }) {
        const workspace = await createTemporaryDirectory(params.files);
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter);
        await provider.refreshCache();
        const collection = provider.getRegisteredCollections()[0];
        const filePath = join(workspace, params.relativePath);
        const getRegisteredType = () =>
            collection.getStoredDataForPath(filePath)?.item.getItemType();

        expect(getRegisteredType()).toBe(
            NonBrunoSpecificItemType.OtherFileType,
        );

        const notifications: { path: string; updateType: FileChangeType }[] =
            [];
        provider.subscribeToUpdates((batch) =>
            batch.forEach(({ data: { item }, updateType }) =>
                notifications.push({ path: item.getPath(), updateType }),
            ),
        );

        await writeFile(filePath, params.validContent);
        fileChangedEmitter.post({
            path: filePath,
            changeType: FileChangeType.Modified,
        });
        await waitUntil(() => getRegisteredType() == BrunoFileType.RequestFile);

        expect(collection.getStoredDataForPath(filePath)?.item).toBeInstanceOf(
            BrunoRequestFile,
        );

        await waitUntil(() => notifications.length > 0);
        expect(notifications.map(({ updateType }) => updateType)).toContain(
            FileChangeType.Created,
        );
    }
});

describe("CollectionItemProvider: deletion of a collection root file", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("unregisters a bru collection when 'bruno.json' is deleted", async () => {
        await expectCollectionToBeUnregisteredOnRootFileDeletion({
            files: {
                "collection/bruno.json": minimalBrunoJson,
                "collection/request.bru":
                    "meta {\n  name: request\n  type: http\n  seq: 1\n}\n",
            },
            rootFileName: "bruno.json",
        });
    });

    it("unregisters a yaml collection when 'opencollection.yml' is deleted", async () => {
        await expectCollectionToBeUnregisteredOnRootFileDeletion({
            files: {
                "collection/opencollection.yml":
                    "opencollection: 1.0.0\ninfo:\n  name: yaml\n",
                "collection/request.yml":
                    "info:\n  name: request\n  type: http\n  seq: 1\n",
            },
            rootFileName: "opencollection.yml",
        });
    });

    async function expectCollectionToBeUnregisteredOnRootFileDeletion(params: {
        files: Record<string, string>;
        rootFileName: string;
    }) {
        const workspace = await createTemporaryDirectory(params.files);
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter);
        await provider.refreshCache();

        expect(provider.getRegisteredCollections()).toHaveLength(1);

        const notifications: { path: string; updateType: FileChangeType }[] =
            [];
        provider.subscribeToUpdates((batch) =>
            batch.forEach(({ data: { item }, updateType }) =>
                notifications.push({ path: item.getPath(), updateType }),
            ),
        );

        fileChangedEmitter.post({
            path: join(workspace, "collection", params.rootFileName),
            changeType: FileChangeType.Deleted,
        });

        await waitUntil(() => provider.getRegisteredCollections().length == 0);
        expect(provider.getRegisteredCollections()).toHaveLength(0);

        await waitUntil(() => notifications.length > 0);
        expect(
            notifications.map(({ path, updateType }) => ({
                path: normalizePath(path),
                updateType,
            })),
        ).toEqual([
            {
                path: normalizePath(join(workspace, "collection")),
                updateType: FileChangeType.Deleted,
            },
        ]);
    }
});

describe("CollectionItemProvider: folder settings files", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("updates the sequence and tags of a folder when its bru folder settings file is added later", async () => {
        const workspace = await createTemporaryDirectory(
            getBruCollectionWithSubfolder(),
        );
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter);
        await provider.refreshCache();
        const folderPath = join(workspace, "collection", "sub");
        const getFolder = () => getRegisteredFolder(provider, folderPath);

        expect(getFolder().getSequence()).toBeUndefined();

        const notifications = recordNotifications(provider);

        await addFolderSettingsFile(
            fileChangedEmitter,
            join(folderPath, "folder.bru"),
            "meta {\n  name: sub\n  seq: 4\n  tags: [\n    a\n  ]\n}\n",
        );

        await waitUntil(() => getFolder().getSequence() == 4);
        expect(getFolder().getTags()).toEqual(["a"]);

        await waitUntil(() =>
            notifications.some(
                ({ path, updateType }) =>
                    normalizePath(path) == normalizePath(folderPath) &&
                    updateType == FileChangeType.Modified,
            ),
        );
        expect(
            notifications.find(
                ({ path, updateType }) =>
                    normalizePath(path) == normalizePath(folderPath) &&
                    updateType == FileChangeType.Modified,
            )?.changedData,
        ).toEqual({
            sequenceChanged: true,
            tagsChanged: true,
            additionalDataChanged: true,
        });
    });

    it("updates the sequence of a folder when its yaml folder settings file is added later", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: yaml\n",
            "collection/sub/request.yml":
                "info:\n  name: request\n  type: http\n  seq: 1\n",
        });
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter);
        await provider.refreshCache();
        const folderPath = join(workspace, "collection", "sub");
        const getFolder = () => getRegisteredFolder(provider, folderPath);

        expect(getFolder().getSequence()).toBeUndefined();

        await addFolderSettingsFile(
            fileChangedEmitter,
            join(folderPath, "folder.yml"),
            "info:\n  name: sub\n  type: folder\n  seq: 3\n",
        );

        await waitUntil(() => getFolder().getSequence() == 3);
    });

    it("updates the settings file path of a folder when its settings file is added without a sequence or tags", async () => {
        const workspace = await createTemporaryDirectory(
            getBruCollectionWithSubfolder(),
        );
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter);
        await provider.refreshCache();
        const folderPath = join(workspace, "collection", "sub");
        const settingsFilePath = join(folderPath, "folder.bru");
        const notifications = recordNotifications(provider);

        expect(
            getRegisteredFolder(provider, folderPath).getSettingsFilePath(),
        ).toBeUndefined();

        await addFolderSettingsFile(
            fileChangedEmitter,
            settingsFilePath,
            "meta {\n  name: sub\n}\n",
        );

        await waitUntil(() => notifications.length > 0);
        expect(
            getRegisteredFolder(provider, folderPath).getSettingsFilePath(),
        ).toBe(settingsFilePath);
        expect(
            notifications.find(
                ({ path, updateType }) =>
                    normalizePath(path) == normalizePath(folderPath) &&
                    updateType == FileChangeType.Modified,
            )?.changedData,
        ).toEqual({
            sequenceChanged: false,
            tagsChanged: false,
            additionalDataChanged: true,
        });
    });

    it("keeps the cached folder item if a modification of its folder settings file does not change anything relevant", async () => {
        const workspace = await createTemporaryDirectory({
            ...getBruCollectionWithSubfolder(),
            "collection/sub/folder.bru": "meta {\n  name: sub\n  seq: 4\n}\n",
        });
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter);
        await provider.refreshCache();
        const folderPath = join(workspace, "collection", "sub");
        const folderBefore = getRegisteredFolder(provider, folderPath);
        const notifications = recordNotifications(provider);

        await modifyFolderSettingsFile(
            fileChangedEmitter,
            join(folderPath, "folder.bru"),
            "meta {\n  name: renamed\n  seq: 4\n}\n",
        );

        await waitUntil(() => notifications.length > 0);
        expect(notifications[0].changedData).toEqual({
            sequenceChanged: false,
            tagsChanged: false,
            additionalDataChanged: false,
        });
        // The additional data of a directory (e.g. its test item) is replaced together with the item. Unnecessary replacements must be avoided,
        // because subscribers only rebuild a directory if they are told that something changed.
        expect(getRegisteredFolder(provider, folderPath)).toBe(folderBefore);
    });

    it("replaces the cached folder item and reports changed additional data if only the additional data is outdated", async () => {
        const workspace = await createTemporaryDirectory({
            ...getBruCollectionWithSubfolder(),
            "collection/sub/folder.bru": "meta {\n  name: sub\n  seq: 4\n}\n",
        });
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter, {
            isAdditionalDataOutdated: () => true,
        });
        await provider.refreshCache();
        const folderPath = join(workspace, "collection", "sub");
        const folderBefore = getRegisteredFolder(provider, folderPath);
        const notifications = recordNotifications(provider);

        await modifyFolderSettingsFile(
            fileChangedEmitter,
            join(folderPath, "folder.bru"),
            "meta {\n  name: renamed\n  seq: 4\n}\n",
        );

        // The initial load can also send a notification for the collection root, since its additional data counts as outdated too.
        const getFolderNotification = () =>
            notifications.find(
                ({ path }) => normalizePath(path) == normalizePath(folderPath),
            );
        await waitUntil(() => getFolderNotification() !== undefined);
        expect(getFolderNotification()?.changedData).toEqual({
            sequenceChanged: false,
            tagsChanged: false,
            additionalDataChanged: true,
        });
        expect(getRegisteredFolder(provider, folderPath)).not.toBe(
            folderBefore,
        );
    });

    it("applies the collection settings when collection.bru is created later", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/request.bru":
                "meta {\n  name: request\n  type: http\n  seq: 1\n}\n",
        });
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter);
        await provider.refreshCache();
        const rootDir = join(workspace, "collection");
        const settingsFilePath = join(rootDir, "collection.bru");
        const notifications = recordNotifications(provider);

        expect(
            getRegisteredFolder(provider, rootDir).getSettingsFilePath(),
        ).toBeUndefined();

        await addFolderSettingsFile(
            fileChangedEmitter,
            settingsFilePath,
            "vars:pre-request {\n  added: 1\n}\n",
        );

        await waitUntil(
            () =>
                getRegisteredFolder(provider, rootDir).getSettingsFilePath() ==
                settingsFilePath,
        );
        await waitUntil(() =>
            notifications.some(
                ({ path, updateType }) =>
                    normalizePath(path) == normalizePath(rootDir) &&
                    updateType == FileChangeType.Modified,
            ),
        );
    });

    it("removes the collection settings when collection.bru is deleted", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/collection.bru": "vars:pre-request {\n  added: 1\n}\n",
            "collection/request.bru":
                "meta {\n  name: request\n  type: http\n  seq: 1\n}\n",
        });
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter);
        await provider.refreshCache();
        const rootDir = join(workspace, "collection");
        const settingsFilePath = join(rootDir, "collection.bru");
        const notifications = recordNotifications(provider);

        expect(
            getRegisteredFolder(provider, rootDir).getSettingsFilePath(),
        ).toBe(settingsFilePath);

        await rm(settingsFilePath);
        fileChangedEmitter.post({
            path: settingsFilePath,
            changeType: FileChangeType.Deleted,
        });

        await waitUntil(
            () =>
                getRegisteredFolder(provider, rootDir).getSettingsFilePath() ==
                undefined,
        );
        await waitUntil(() =>
            notifications.some(
                ({ path, updateType }) =>
                    normalizePath(path) == normalizePath(rootDir) &&
                    updateType == FileChangeType.Modified,
            ),
        );
    });

    async function addFolderSettingsFile(
        fileChangedEmitter: Evt<FileChangedEvent>,
        path: string,
        content: string,
    ) {
        await writeFile(path, content);
        fileChangedEmitter.post({
            path,
            changeType: FileChangeType.Created,
        });
    }

    async function modifyFolderSettingsFile(
        fileChangedEmitter: Evt<FileChangedEvent>,
        path: string,
        content: string,
    ) {
        await writeFile(path, content);
        fileChangedEmitter.post({
            path,
            changeType: FileChangeType.Modified,
        });
    }

    function getBruCollectionWithSubfolder() {
        return {
            "collection/bruno.json": minimalBrunoJson,
            "collection/sub/request.bru":
                "meta {\n  name: request\n  type: http\n  seq: 1\n}\n",
        };
    }
});

describe("CollectionItemProvider: modified request files", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it.each([
        {
            change: "the sequence",
            newContent: getRequestContent(2, "a"),
            isAdditionalDataOutdated: false,
            expected: {
                sequenceChanged: true,
                tagsChanged: false,
                additionalDataChanged: false,
            },
        },
        {
            change: "the tags",
            newContent: getRequestContent(1, "b"),
            isAdditionalDataOutdated: false,
            expected: {
                sequenceChanged: false,
                tagsChanged: true,
                additionalDataChanged: false,
            },
        },
        {
            change: "the additional data",
            newContent: getRequestContent(1, "a"),
            isAdditionalDataOutdated: true,
            expected: {
                sequenceChanged: false,
                tagsChanged: false,
                additionalDataChanged: true,
            },
        },
        {
            change: "nothing relevant",
            newContent: `${getRequestContent(1, "a")}\ndocs {\n  text\n}\n`,
            isAdditionalDataOutdated: false,
            expected: undefined,
        },
    ])(
        "reports the changed data, if $change changed",
        async ({ newContent, isAdditionalDataOutdated, expected }) => {
            const workspace = await createTemporaryDirectory({
                "collection/bruno.json": minimalBrunoJson,
                "collection/request.bru": getRequestContent(1, "a"),
            });
            const fileChangedEmitter = Evt.create<FileChangedEvent>();
            const provider = createProvider(workspace, fileChangedEmitter, {
                isAdditionalDataOutdated: () => isAdditionalDataOutdated,
            });
            await provider.refreshCache();
            const notifications = recordNotifications(provider);
            const path = join(workspace, "collection", "request.bru");

            await writeFile(path, newContent);
            fileChangedEmitter.post({
                path,
                changeType: FileChangeType.Modified,
            });

            const getRequestNotification = () =>
                notifications.find(
                    (notification) =>
                        normalizePath(notification.path) == normalizePath(path),
                );
            await waitUntil(() => getRequestNotification() !== undefined);
            expect(getRequestNotification()).toEqual({
                path,
                updateType: FileChangeType.Modified,
                changedData: expected,
            });
        },
    );

    function getRequestContent(sequence: number, tag: string) {
        return `meta {\n  name: request\n  type: http\n  seq: ${sequence}\n  tags: [\n    ${tag}\n  ]\n}\n`;
    }
});

describe("CollectionItemProvider: order of the batched notifications", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("notifies about the deletion of a path before its re-creation", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/request.bru":
                "meta {\n  name: request\n  type: http\n  seq: 1\n}\n",
        });
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter);
        await provider.refreshCache();
        const notifications = recordNotifications(provider);

        const requestPath = join(workspace, "collection", "request.bru");
        fileChangedEmitter.post({
            path: requestPath,
            changeType: FileChangeType.Deleted,
        });
        fileChangedEmitter.post({
            path: requestPath,
            changeType: FileChangeType.Created,
        });

        await waitUntil(() => notifications.length >= 2);
        expect(notifications.map(({ updateType }) => updateType)).toEqual([
            FileChangeType.Deleted,
            FileChangeType.Created,
        ]);
    });
});

describe("CollectionItemProvider: root information passed to the data provider", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("flags the root directory and the root file of a bru collection when loading the cache", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/request.bru":
                "meta {\n  name: request\n  type: http\n  seq: 1\n}\n",
            "collection/sub/bruno.json": minimalBrunoJson,
        });
        const rootInfos = new Map<string, RootInfo>();
        const provider = createProvider(workspace, undefined, {
            callback: recordRootInfo(rootInfos),
        });

        await provider.refreshCache();

        expect(getRootInfo(rootInfos, workspace, "collection")).toEqual({
            isCollectionRoot: true,
            isCollectionRootFile: false,
        });
        expect(
            getRootInfo(rootInfos, workspace, "collection/bruno.json"),
        ).toEqual({ isCollectionRoot: false, isCollectionRootFile: true });
        expect(
            getRootInfo(rootInfos, workspace, "collection/request.bru"),
        ).toEqual({ isCollectionRoot: false, isCollectionRootFile: false });
        expect(
            getRootInfo(rootInfos, workspace, "collection/sub/bruno.json"),
        ).toEqual({ isCollectionRoot: false, isCollectionRootFile: false });
    });

    it("flags the root directory and the root file of a yaml collection when loading the cache", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: yaml\n",
            "collection/request.yml":
                "info:\n  name: request\n  type: http\n  seq: 1\n",
        });
        const rootInfos = new Map<string, RootInfo>();
        const provider = createProvider(workspace, undefined, {
            callback: recordRootInfo(rootInfos),
        });

        await provider.refreshCache();

        expect(getRootInfo(rootInfos, workspace, "collection")).toEqual({
            isCollectionRoot: true,
            isCollectionRootFile: false,
        });
        expect(
            getRootInfo(rootInfos, workspace, "collection/opencollection.yml"),
        ).toEqual({ isCollectionRoot: false, isCollectionRootFile: true });
        expect(
            getRootInfo(rootInfos, workspace, "collection/request.yml"),
        ).toEqual({ isCollectionRoot: false, isCollectionRootFile: false });
    });

    it("does not flag a file with the name of the root file that is created in a subfolder", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/request.bru":
                "meta {\n  name: request\n  type: http\n  seq: 1\n}\n",
            "collection/sub/placeholder.txt": "",
        });
        const rootInfos = new Map<string, RootInfo>();
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter, {
            callback: recordRootInfo(rootInfos),
        });
        await provider.refreshCache();

        const createdPath = join(workspace, "collection", "sub", "bruno.json");
        await writeFile(createdPath, minimalBrunoJson);
        fileChangedEmitter.post({
            path: createdPath,
            changeType: FileChangeType.Created,
        });

        await waitUntil(() => rootInfos.has(normalizePath(createdPath)));
        expect(
            getRootInfo(rootInfos, workspace, "collection/sub/bruno.json"),
        ).toEqual({ isCollectionRoot: false, isCollectionRootFile: false });
    });

    it("keeps the flags of the root directory when 'opencollection.yml' of a yaml collection is modified", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: yaml\n",
        });
        const rootInfos = new Map<string, RootInfo>();
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter, {
            callback: recordRootInfo(rootInfos),
        });
        await provider.refreshCache();
        rootInfos.clear();

        const rootFilePath = join(
            workspace,
            "collection",
            "opencollection.yml",
        );
        await writeFile(rootFilePath, "info:\n  name: renamed\n");
        fileChangedEmitter.post({
            path: rootFilePath,
            changeType: FileChangeType.Modified,
        });

        await waitUntil(() =>
            rootInfos.has(normalizePath(join(workspace, "collection"))),
        );
        expect(getRootInfo(rootInfos, workspace, "collection")).toEqual({
            isCollectionRoot: true,
            isCollectionRootFile: false,
        });
    });

    function recordRootInfo(rootInfos: Map<string, RootInfo>) {
        return (
            item: CollectionItem,
            isCollectionRoot: boolean,
            isCollectionRootFile: boolean,
        ) => {
            rootInfos.set(normalizePath(item.getPath()), {
                isCollectionRoot,
                isCollectionRootFile,
            });
            return undefined;
        };
    }

    function getRootInfo(
        rootInfos: Map<string, RootInfo>,
        workspace: string,
        relativePath: string,
    ) {
        return rootInfos.get(normalizePath(join(workspace, relativePath)));
    }
});

describe("CollectionItemProvider: additional context roots", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("finds all collections sharing a context root, but not collections with a root that only has a common name prefix", async () => {
        const requestContent =
            "meta {\n  name: request\n  type: http\n  seq: 1\n}\n";
        const workspace = await createTemporaryDirectory({
            "colA/bruno.json": JSON.stringify({
                type: "collection",
                scripts: { additionalContextRoots: ["../shared"] },
            }),
            "colA/request.bru": requestContent,
            "colB/bruno.json": JSON.stringify({
                type: "collection",
                scripts: { additionalContextRoots: ["../shared"] },
            }),
            "colB/request.bru": requestContent,
            "colC/bruno.json": JSON.stringify({
                type: "collection",
                scripts: { additionalContextRoots: ["../shared-old"] },
            }),
            "colC/request.bru": requestContent,
            "shared/script.js": "",
            "shared-old/script.js": "",
        });
        const provider = createProvider(workspace);
        await provider.refreshCache();

        const getRootNames = (path: string) =>
            provider
                .getCollectionsWithAdditionalContextRootContainingItem(path)
                .map((collection) => basename(collection.getRootDirectory()))
                .sort();

        expect(getRootNames(join(workspace, "shared", "script.js"))).toEqual([
            "colA",
            "colB",
        ]);
        expect(
            getRootNames(join(workspace, "shared-old", "script.js")),
        ).toEqual(["colC"]);
        expect(getRootNames(join(workspace, "other", "script.js"))).toEqual([]);
    });
});

describe("CollectionItemProvider: '.env' file in the collection root", () => {
    const createTemporaryDirectory = useTemporaryDirectories();
    const requestContent =
        "meta {\n  name: request\n  type: http\n  seq: 1\n}\n";

    it("provides the keys of the file after the initial load", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/request.bru": requestContent,
            "collection/.env": "API_URL=http://localhost\nTOKEN=fake\n",
        });
        const provider = createProvider(workspace);
        await provider.refreshCache();

        const processEnvFile = provider
            .getRegisteredCollections()[0]
            .getProcessEnvFile();

        expect(normalizePath(processEnvFile?.path ?? "")).toBe(
            normalizePath(join(workspace, "collection", ".env")),
        );
        expect(processEnvFile?.variables.map(({ key }) => key)).toEqual([
            "API_URL",
            "TOKEN",
        ]);
    });

    it("has no file if there is no '.env' file", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/request.bru": requestContent,
        });
        const provider = createProvider(workspace);
        await provider.refreshCache();

        expect(
            provider.getRegisteredCollections()[0].getProcessEnvFile(),
        ).toBeUndefined();
    });

    it("provides the keys of a yaml collection", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: yaml\n",
            "collection/.env": "KEY=fake\n",
        });
        const provider = createProvider(workspace);
        await provider.refreshCache();

        expect(
            provider
                .getRegisteredCollections()[0]
                .getProcessEnvFile()
                ?.variables.map(({ key }) => key),
        ).toEqual(["KEY"]);
    });

    it("updates the keys when the file is created, modified and deleted", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/request.bru": requestContent,
        });
        const envFilePath = join(workspace, "collection", ".env");
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter);
        await provider.refreshCache();
        const collection = provider.getRegisteredCollections()[0];
        const getKeys = () =>
            collection.getProcessEnvFile()?.variables.map(({ key }) => key);

        await writeFile(envFilePath, "FIRST=1\n");
        fileChangedEmitter.post({
            path: envFilePath,
            changeType: FileChangeType.Created,
        });
        await waitUntil(() => getKeys()?.join() == "FIRST");

        await writeFile(envFilePath, "FIRST=1\nSECOND=2\n");
        fileChangedEmitter.post({
            path: envFilePath,
            changeType: FileChangeType.Modified,
        });
        await waitUntil(() => getKeys()?.join() == "FIRST,SECOND");

        await rm(envFilePath);
        fileChangedEmitter.post({
            path: envFilePath,
            changeType: FileChangeType.Deleted,
        });
        await waitUntil(() => getKeys() === undefined);
    });

    it("ignores other '.env' files", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/request.bru": requestContent,
            "collection/.env.sample": "SAMPLE=1\n",
            "collection/sub/.env": "NESTED=1\n",
        });
        const collectionDirectory = join(workspace, "collection");
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(workspace, fileChangedEmitter);
        await provider.refreshCache();
        const collection = provider.getRegisteredCollections()[0];
        const getKeys = () =>
            collection.getProcessEnvFile()?.variables.map(({ key }) => key);

        expect(getKeys()).toBeUndefined();

        // If events of other files were (wrongly) handled like events of the root '.env' file, they would read it.
        await writeFile(join(collectionDirectory, ".env"), "ROOT=1\n");
        for (const relativePath of [".env.sample", "sub/.env"]) {
            fileChangedEmitter.post({
                path: join(collectionDirectory, relativePath),
                changeType: FileChangeType.Modified,
            });
        }
        // The events are handled in order, so the item notification for the following creation shows that the events before it were handled.
        const notifiedPaths: string[] = [];
        provider.subscribeToUpdates((notifications) =>
            notifications.forEach(({ data: { item } }) =>
                notifiedPaths.push(item.getPath()),
            ),
        );
        const sentinelPath = join(collectionDirectory, "sentinel.bru");
        await writeFile(sentinelPath, requestContent);
        fileChangedEmitter.post({
            path: sentinelPath,
            changeType: FileChangeType.Created,
        });
        await waitUntil(() => notifiedPaths.length > 0);

        expect(getKeys()).toBeUndefined();

        // The same file is read when its own event is handled.
        fileChangedEmitter.post({
            path: join(collectionDirectory, ".env"),
            changeType: FileChangeType.Created,
        });
        await waitUntil(() => getKeys()?.join() == "ROOT");
    });
});

describe("CollectionItemProvider: Bruno workspaces", () => {
    const createTemporaryDirectory = useTemporaryDirectories();
    const requestContent =
        "meta {\n  name: request\n  type: http\n  seq: 1\n}\n";
    const workspaceFileContent = (...collectionPaths: string[]) =>
        `opencollection: 1.0.0\ninfo:\n  name: Test workspace\n  type: workspace\ncollections:\n${collectionPaths
            .map((path) => `  - name: ${basename(path)}\n    path: ${path}\n`)
            .join("")}`;
    const devEnvironmentContent = `name: dev
variables:
  - name: globalToken
    value: global-value
  - name: apiKey
    secret: true
    value: must-not-be-stored
  - name: disabledVar
    value: x
    disabled: true
`;

    it("links the collections that are listed in the 'workspace.yml', also those outside of the workspace folder", async () => {
        const folder = await createFolder();
        const provider = createProvider(folder);

        await provider.refreshCache();

        expect(getWorkspaceName(provider, "a")).toBe("Test workspace");
        expect(getWorkspaceName(provider, "b")).toBe("Test workspace");
        expect(getWorkspaceName(provider, "unlisted")).toBeUndefined();
        expect(provider.getBrunoWorkspaces()).toHaveLength(1);
        expect(getCollection(provider, "a").getBrunoWorkspace()).toBe(
            getCollection(provider, "b").getBrunoWorkspace(),
        );
    });

    it("reads the files of a Bruno workspace only after its watcher is ready, so that files created in between are not missed", async () => {
        const folder = await createFolder();
        const collectionWatcher = new CollectionWatcher(
            Evt.create<FileChangedEvent>(),
            [folder],
        );
        const startWatching =
            collectionWatcher.startWatchingBrunoWorkspace.bind(
                collectionWatcher,
            );
        let markWatcherAsReady = () => {};
        const watcherReady = new Promise<void>(
            (resolve) => (markWatcherAsReady = resolve),
        );
        const startWatchingSpy = jest
            .spyOn(collectionWatcher, "startWatchingBrunoWorkspace")
            .mockImplementation(async (rootDirectory, isRelevantPath) => {
                await startWatching(rootDirectory, isRelevantPath);
                await watcherReady;
            });
        const provider = createProvider(folder, undefined, {
            collectionWatcher,
        });

        const load = provider.ensureCacheIsLoaded();
        await waitUntil(() => startWatchingSpy.mock.calls.length > 0);
        await mkdir(join(folder, "ws", "environments"));
        await writeFile(
            join(folder, "ws", "environments", "dev.yml"),
            devEnvironmentContent,
        );
        markWatcherAsReady();
        await load;

        expect(
            getCollection(provider, "a")
                .getBrunoWorkspace()
                ?.getEnvironments()
                .map(({ environmentName }) => environmentName),
        ).toEqual(["dev"]);
    });

    it("ignores 'workspace.yml' files that are not the file of a Bruno workspace", async () => {
        const folder = await createFolder({
            "other/workspace.yml": "info:\n  name: x\n  type: collection\n",
            "invalid/workspace.yml": "info: [",
        });
        const provider = createProvider(folder);

        await provider.refreshCache();

        expect(provider.getBrunoWorkspaces()).toHaveLength(1);
    });

    it("loads the global environments and the keys of the '.env' file, but no secret values", async () => {
        const folder = await createFolder({
            "ws/environments/dev.yml": devEnvironmentContent,
            "ws/environments/notes.txt": "not an environment",
            "ws/.env": "WORKSPACE_KEY=fake\n",
        });
        const provider = createProvider(folder);

        await provider.refreshCache();

        const workspace = getCollection(provider, "a").getBrunoWorkspace()!;
        const environments = workspace.getEnvironments();

        expect(
            environments.map(({ environmentName }) => environmentName),
        ).toEqual(["dev"]);
        expect(
            environments[0].item
                .getVariables()
                .map(({ key, value, secret }) => ({ key, value, secret })),
        ).toEqual([
            { key: "globalToken", value: "global-value", secret: undefined },
            { key: "apiKey", value: "", secret: true },
        ]);
        expect(
            workspace.getProcessEnvFile()?.variables.map(({ key }) => key),
        ).toEqual(["WORKSPACE_KEY"]);
    });

    it("does not consider Bruno workspaces outside of the opened folders", async () => {
        const folder = await createFolder();
        const provider = createProvider(join(folder, "ws", "collections"));

        await provider.refreshCache();

        // The Bruno workspace itself is outside of the opened folder, so it is not considered.
        expect(provider.getBrunoWorkspaces()).toHaveLength(0);
        expect(getWorkspaceName(provider, "a")).toBeUndefined();
    });

    it("updates the global environments when files are created, modified and deleted", async () => {
        const folder = await createFolder();
        const environmentPath = join(folder, "ws", "environments", "dev.yml");
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(folder, fileChangedEmitter);
        await provider.refreshCache();
        const workspace = getCollection(provider, "a").getBrunoWorkspace()!;
        const getKeys = () =>
            workspace
                .getEnvironments()
                .flatMap(({ item }) =>
                    item.getVariables().map(({ key }) => key),
                );

        expect(getKeys()).toEqual([]);

        await mkdir(join(folder, "ws", "environments"));
        await writeFile(
            environmentPath,
            "name: dev\nvariables:\n  - name: A\n    value: '1'\n",
        );
        fileChangedEmitter.post({
            path: environmentPath,
            changeType: FileChangeType.Created,
        });
        await waitUntil(() => getKeys().join() == "A");

        await writeFile(
            environmentPath,
            "name: dev\nvariables:\n  - name: A\n    value: '1'\n  - name: B\n    value: '2'\n",
        );
        fileChangedEmitter.post({
            path: environmentPath,
            changeType: FileChangeType.Modified,
        });
        await waitUntil(() => getKeys().join() == "A,B");

        await rm(environmentPath);
        fileChangedEmitter.post({
            path: environmentPath,
            changeType: FileChangeType.Deleted,
        });
        await waitUntil(() => getKeys().length == 0);
    });

    it("removes all global environments when the 'environments' folder is deleted", async () => {
        const folder = await createFolder({
            "ws/environments/dev.yml": devEnvironmentContent,
            "ws/environments/prod.yml": "name: prod\nvariables: []\n",
        });
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(folder, fileChangedEmitter);
        await provider.refreshCache();
        const workspace = getCollection(provider, "a").getBrunoWorkspace()!;

        expect(workspace.getEnvironments()).toHaveLength(2);

        fileChangedEmitter.post({
            path: join(folder, "ws", "environments"),
            changeType: FileChangeType.Deleted,
        });
        await waitUntil(() => workspace.getEnvironments().length == 0);
    });

    it("never stores the value of a secret variable that is added later", async () => {
        const folder = await createFolder();
        const environmentPath = join(folder, "ws", "environments", "dev.yml");
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(folder, fileChangedEmitter);
        await provider.refreshCache();
        const workspace = getCollection(provider, "a").getBrunoWorkspace()!;

        await mkdir(join(folder, "ws", "environments"));
        await writeFile(environmentPath, devEnvironmentContent);
        fileChangedEmitter.post({
            path: environmentPath,
            changeType: FileChangeType.Created,
        });
        await waitUntil(() => workspace.getEnvironments().length == 1);

        expect(JSON.stringify(workspace.getEnvironments())).not.toContain(
            "must-not-be-stored",
        );
    });

    it("does not add an empty environment if an event arrives for a global environment file that does not exist anymore", async () => {
        const folder = await createFolder({
            "ws/environments/dev.yml": devEnvironmentContent,
        });
        const environmentPath = join(folder, "ws", "environments", "dev.yml");
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(folder, fileChangedEmitter);
        await provider.refreshCache();
        const workspace = getCollection(provider, "a").getBrunoWorkspace()!;
        expect(workspace.getEnvironments()).toHaveLength(1);

        await rm(environmentPath);
        fileChangedEmitter.post({
            path: environmentPath,
            changeType: FileChangeType.Modified,
        });

        await waitUntil(() => workspace.getEnvironments().length == 0);
    });

    it("updates both '.env' files if the Bruno workspace folder is also a collection root", async () => {
        const folder = await createFolder({
            "unlisted/workspace.yml": workspaceFileContent("."),
        });
        const envFilePath = join(folder, "unlisted", ".env");
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(folder, fileChangedEmitter);
        await provider.refreshCache();
        const collection = getCollection(provider, "unlisted");
        const workspace = collection.getBrunoWorkspace()!;

        await writeFile(envFilePath, "SHARED_KEY=1\n");
        fileChangedEmitter.post({
            path: envFilePath,
            changeType: FileChangeType.Created,
        });

        await waitUntil(
            () =>
                collection.getProcessEnvFile()?.variables.length == 1 &&
                workspace.getProcessEnvFile()?.variables.length == 1,
        );
    });

    it("updates the keys of the workspace '.env' file when it is created, modified and deleted", async () => {
        const folder = await createFolder();
        const envFilePath = join(folder, "ws", ".env");
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(folder, fileChangedEmitter);
        await provider.refreshCache();
        const workspace = getCollection(provider, "a").getBrunoWorkspace()!;
        const getKeys = () =>
            workspace.getProcessEnvFile()?.variables.map(({ key }) => key);

        await writeFile(envFilePath, "FIRST=1\n");
        fileChangedEmitter.post({
            path: envFilePath,
            changeType: FileChangeType.Created,
        });
        await waitUntil(() => getKeys()?.join() == "FIRST");

        await writeFile(envFilePath, "FIRST=1\nSECOND=2\n");
        fileChangedEmitter.post({
            path: envFilePath,
            changeType: FileChangeType.Modified,
        });
        await waitUntil(() => getKeys()?.join() == "FIRST,SECOND");

        await rm(envFilePath);
        fileChangedEmitter.post({
            path: envFilePath,
            changeType: FileChangeType.Deleted,
        });
        await waitUntil(() => getKeys() === undefined);
        // The '.env' file of a collection is a different file.
        expect(
            getCollection(provider, "a").getProcessEnvFile(),
        ).toBeUndefined();
    });

    it("updates the links when collections are added to or removed from the 'workspace.yml'", async () => {
        const folder = await createFolder();
        const workspaceFilePath = join(folder, "ws", "workspace.yml");
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(folder, fileChangedEmitter);
        await provider.refreshCache();
        const modifyWorkspaceFile = async (...collectionPaths: string[]) => {
            await writeFile(
                workspaceFilePath,
                workspaceFileContent(...collectionPaths),
            );
            fileChangedEmitter.post({
                path: workspaceFilePath,
                changeType: FileChangeType.Modified,
            });
        };

        await modifyWorkspaceFile("collections/a", "../unlisted");
        await waitUntil(
            () => getWorkspaceName(provider, "unlisted") == "Test workspace",
        );
        expect(getWorkspaceName(provider, "b")).toBeUndefined();
        expect(getWorkspaceName(provider, "a")).toBe("Test workspace");

        await modifyWorkspaceFile("collections/a");
        await waitUntil(
            () => getWorkspaceName(provider, "unlisted") === undefined,
        );
        expect(getWorkspaceName(provider, "a")).toBe("Test workspace");
    });

    it("keeps the last known state while the 'workspace.yml' is invalid", async () => {
        const folder = await createFolder();
        const workspaceFilePath = join(folder, "ws", "workspace.yml");
        const debugMessages: string[] = [];
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(folder, fileChangedEmitter, {
            logger: createLogger({
                debug: (message) => debugMessages.push(message),
            }),
        });
        await provider.refreshCache();

        await writeFile(workspaceFilePath, "info: [");
        fileChangedEmitter.post({
            path: workspaceFilePath,
            changeType: FileChangeType.Modified,
        });

        // The provider logs that it ignores the invalid file only after it has finished handling the change.
        await waitUntil(() =>
            debugMessages.some((message) =>
                message.includes("Keeping the last known state"),
            ),
        );
        expect(getWorkspaceName(provider, "a")).toBe("Test workspace");
        expect(getWorkspaceName(provider, "b")).toBe("Test workspace");
    });

    it("removes the links when the 'workspace.yml' is deleted", async () => {
        const folder = await createFolder();
        const workspaceFilePath = join(folder, "ws", "workspace.yml");
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(folder, fileChangedEmitter);
        await provider.refreshCache();

        await rm(workspaceFilePath);
        fileChangedEmitter.post({
            path: workspaceFilePath,
            changeType: FileChangeType.Deleted,
        });

        await waitUntil(() => getWorkspaceName(provider, "a") === undefined);
        expect(getWorkspaceName(provider, "b")).toBeUndefined();
        expect(provider.getBrunoWorkspaces()).toHaveLength(0);
    });

    it("ignores files with the same names within the collections of the workspace", async () => {
        const folder = await createFolder();
        const collectionDirectory = join(folder, "ws", "collections", "a");
        const fileChangedEmitter = Evt.create<FileChangedEvent>();
        const provider = createProvider(folder, fileChangedEmitter);
        await provider.refreshCache();
        const workspace = getCollection(provider, "a").getBrunoWorkspace()!;

        await mkdir(join(collectionDirectory, "environments"));
        await writeFile(join(collectionDirectory, ".env"), "COLLECTION=1\n");
        await writeFile(
            join(collectionDirectory, "environments", "dev.yml"),
            devEnvironmentContent,
        );
        for (const relativePath of [".env", "environments/dev.yml"]) {
            fileChangedEmitter.post({
                path: join(collectionDirectory, relativePath),
                changeType: FileChangeType.Created,
            });
        }
        // The collection '.env' file is read as well, which shows that the events were handled.
        await waitUntil(
            () =>
                getCollection(provider, "a").getProcessEnvFile() !== undefined,
        );

        expect(workspace.getEnvironments()).toEqual([]);
        expect(workspace.getProcessEnvFile()).toBeUndefined();
    });

    it("finds new Bruno workspaces and removed ones when the cache is refreshed", async () => {
        const folder = await createFolder();
        const provider = createProvider(folder);
        await provider.refreshCache();

        await writeFile(
            join(folder, "unlisted", "workspace.yml"),
            workspaceFileContent("."),
        );
        await rm(join(folder, "ws", "workspace.yml"));
        await provider.refreshCache();

        expect(
            provider
                .getBrunoWorkspaces()
                .map((w) => basename(w.getRootDirectory())),
        ).toEqual(["unlisted"]);
        expect(getWorkspaceName(provider, "unlisted")).toBe("Test workspace");
        expect(getWorkspaceName(provider, "a")).toBeUndefined();
    });

    it("uses the first workspace by root directory if a collection is listed by multiple ones", async () => {
        const folder = await createFolder({
            "ws2/workspace.yml": `info:\n  name: Second\n  type: workspace\ncollections:\n  - path: ../ws/collections/a\n`,
        });
        const warnings: string[] = [];
        const provider = createProvider(folder, undefined, {
            logger: createLogger({ warn: (message) => warnings.push(message) }),
        });

        await provider.refreshCache();

        expect(getWorkspaceName(provider, "a")).toBe("Test workspace");
        expect(
            warnings.some((message) =>
                message.includes("multiple Bruno workspaces"),
            ),
        ).toBe(true);
    });

    /** The VS Code workspace folder contains the Bruno workspace (`ws`), a collection outside of it (`outside/b`) and one that is not listed (`unlisted`). */
    async function createFolder(files: Record<string, string> = {}) {
        return await createTemporaryDirectory({
            "ws/workspace.yml": workspaceFileContent(
                "collections/a",
                "../outside/b",
            ),
            "ws/collections/a/bruno.json": minimalBrunoJson,
            "ws/collections/a/request.bru": requestContent,
            "outside/b/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: b\n",
            "unlisted/bruno.json": minimalBrunoJson,
            "unlisted/request.bru": requestContent,
            ...files,
        });
    }

    function getCollection(
        provider: CollectionItemProvider<undefined>,
        name: string,
    ) {
        return provider
            .getRegisteredCollections()
            .find(
                (collection) => basename(collection.getRootDirectory()) == name,
            )!;
    }

    function getWorkspaceName(
        provider: CollectionItemProvider<undefined>,
        collectionName: string,
    ) {
        return getCollection(provider, collectionName)
            .getBrunoWorkspace()
            ?.getName();
    }
});

// The files are written right before syncing them, so the file watcher cannot have reported them yet.
describe("CollectionItemProvider.syncPaths", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("registers a created file", async () => {
        const { provider, rootDir } = await loadCollection();
        const path = join(rootDir, "new.bru");
        await writeFile(path, getRequestContent(2));

        await provider.syncPaths([path]);

        expect(getSequence(provider, path)).toBe(2);
    });

    it("updates a modified file", async () => {
        const { provider, rootDir } = await loadCollection();
        const path = join(rootDir, "folder", "request.bru");
        await writeFile(path, getRequestContent(5));

        await provider.syncPaths([path]);

        expect(getSequence(provider, path)).toBe(5);
    });

    it("removes a deleted folder with its descendants", async () => {
        const { provider, rootDir } = await loadCollection();
        const folder = join(rootDir, "folder");
        await rm(folder, { recursive: true });

        await provider.syncPaths([folder]);

        expect(getRegisteredPaths(provider)).toEqual([
            normalizePath(rootDir),
            join(rootDir, "bruno.json"),
        ]);
    });

    it("registers a created folder with its descendants", async () => {
        const { provider, rootDir } = await loadCollection();
        const folder = join(rootDir, "other");
        const path = join(folder, "nested", "request.bru");
        await mkdir(join(folder, "nested"), { recursive: true });
        await writeFile(path, getRequestContent(3));

        await provider.syncPaths([folder]);

        expect(getRegisteredPaths(provider)).toEqual(
            expect.arrayContaining([folder, join(folder, "nested"), path]),
        );
        expect(getSequence(provider, path)).toBe(3);
    });

    it("removes the descendants of a folder that do not exist anymore", async () => {
        const { provider, rootDir } = await loadCollection();
        const folder = join(rootDir, "folder");
        const oldPath = join(folder, "request.bru");
        const newPath = join(folder, "renamed.bru");
        await rm(oldPath);
        await writeFile(newPath, getRequestContent(1));

        await provider.syncPaths([folder]);

        expect(getRegisteredPaths(provider)).not.toContain(oldPath);
        expect(getRegisteredPaths(provider)).toContain(newPath);
    });

    it("ignores paths outside of the registered collections", async () => {
        const { provider, rootDir } = await loadCollection();
        const before = getRegisteredPaths(provider);

        await provider.syncPaths([join(rootDir, "..", "unrelated.bru")]);

        expect(getRegisteredPaths(provider)).toEqual(before);
    });

    it("sends the notifications for the synced paths when flushed", async () => {
        const { provider, rootDir } = await loadCollection();
        const notifications = recordNotifications(provider);
        const path = join(rootDir, "new.bru");
        await writeFile(path, getRequestContent(2));

        await provider.syncPaths([path]);
        provider.flushPendingNotifications();

        expect(notifications).toEqual([
            { path, updateType: FileChangeType.Created },
        ]);
    });

    async function loadCollection() {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            "collection/folder/request.bru": getRequestContent(1),
        });
        const provider = createProvider(workspace);
        await provider.ensureCacheIsLoaded();

        return { provider, rootDir: join(workspace, "collection") };
    }

    function getRequestContent(sequence: number) {
        return `meta {\n  name: request\n  type: http\n  seq: ${sequence}\n}\n`;
    }

    function getSequence(
        provider: CollectionItemProvider<undefined>,
        path: string,
    ) {
        return (
            provider.getRegisteredItemAndCollection(path)?.data.item as
                BrunoRequestFile | undefined
        )?.getSequence();
    }

    function getRegisteredPaths(provider: CollectionItemProvider<undefined>) {
        return provider
            .getRegisteredCollections()[0]
            .getAllStoredDataForCollection()
            .map(({ item }) => item.getPath())
            .sort();
    }
});

function createProvider(
    workspace: string,
    fileChangedEmitter = Evt.create<FileChangedEvent>(),
    options?: {
        logger?: Logger;
        runInitialCacheLoad?: (load: () => Promise<void>) => Promise<void>;
        callback?: AdditionalDataCallback;
        isAdditionalDataOutdated?: () => boolean;
        collectionWatcher?: CollectionWatcher;
    },
) {
    const collectionWatcher =
        options?.collectionWatcher ??
        new CollectionWatcher(fileChangedEmitter, [workspace]);
    const provider = new CollectionItemProvider<undefined>({
        collectionWatcher,
        workspaceFolders: [workspace],
        additionalDataProvider: {
            paramType:
                AdditionalCollectionDataProviderType.SimpleCollectionItem,
            callback: options?.callback ?? (() => undefined),
            isAdditionalDataOutdated:
                options?.isAdditionalDataOutdated ?? (() => false),
        },
        filePathsToIgnore: [],
        logger: options?.logger,
        runInitialCacheLoad: options?.runInitialCacheLoad,
    });
    disposables.push(provider, collectionWatcher);

    return provider;
}

function recordNotifications(provider: CollectionItemProvider<undefined>) {
    const notifications: {
        path: string;
        updateType: FileChangeType;
        changedData?: {
            sequenceChanged: boolean;
            tagsChanged: boolean;
            additionalDataChanged: boolean;
        };
    }[] = [];

    provider.subscribeToUpdates((batch) =>
        batch.forEach((notification) =>
            notifications.push({
                path: notification.data.item.getPath(),
                updateType: notification.updateType,
                changedData:
                    notification.updateType == FileChangeType.Modified
                        ? notification.changedData
                        : undefined,
            }),
        ),
    );

    return notifications;
}

function getRegisteredFolder(
    provider: CollectionItemProvider<undefined>,
    folderPath: string,
) {
    return provider
        .getRegisteredCollections()[0]
        .getStoredDataForPath(folderPath)?.item as CollectionDirectory;
}

/** A load is counted by the info log entry that the provider writes after finishing a scan of the file system. */
function createProviderWithLoadCounter(
    workspace: string,
    options?: {
        runInitialCacheLoad?: (load: () => Promise<void>) => Promise<void>;
    },
) {
    let numberOfLoads = 0;
    const logger = createLogger({
        info: (message) => {
            if (message.includes("Cache refresh duration")) {
                numberOfLoads++;
            }
        },
    });

    return {
        provider: createProvider(workspace, undefined, { ...options, logger }),
        getNumberOfLoads: () => numberOfLoads,
    };
}

interface RootInfo {
    isCollectionRoot: boolean;
    isCollectionRootFile: boolean;
}

type AdditionalDataCallback = (
    item: CollectionItem,
    isCollectionRoot: boolean,
    isCollectionRootFile: boolean,
) => undefined;

/** Returns the registered collections with the given directory names, as modifiable instances. */
function getCollectionsByName(
    provider: ReturnType<typeof createProvider>,
    names: string[],
) {
    return names.map((name) => {
        const collection = provider
            .getRegisteredCollections()
            .find(
                (registered) => basename(registered.getRootDirectory()) == name,
            );

        if (!collection) {
            throw new Error(`Collection '${name}' is not registered.`);
        }

        return collection as unknown as Collection<undefined>;
    });
}

function createLogger(
    handlers: Partial<Pick<Logger, "debug" | "info" | "warn">>,
): Logger {
    return {
        trace: () => {},
        debug: () => {},
        info: () => {},
        warn: () => {},
        error: () => {},
        dispose: () => {},
        ...handlers,
    };
}
