import {
    describe,
    it,
    expect,
    jest,
    beforeEach,
    afterEach,
} from "@jest/globals";
import {
    CancellationToken,
    TestController,
    TestItem,
    TestRunRequest,
    TextDocument,
    TextDocumentChangeEvent,
    Uri,
    workspace,
} from "vscode";
import {
    BrunoRequestFile,
    CollectionFormat,
    CollectionItem,
    FileChangeType,
} from "@global_shared";
import { TypedCollectionItemProvider } from "@shared";
import {
    createCollectionForTestTree,
    createDirectoryItem as dir,
    createExtensionContextStub,
    createRequestFileItem as file,
    getTestTreePaths,
    inTestTreeRoot,
    testTreeRoot as root,
} from "../_testingUtils";
import { activateRunner } from "./activateRunner";
import { startTestRun } from "./internal/startTestRun";
import { TestRunnerDataHelper } from "./testRunnerDataHelper";
import { findTestItemInTree } from "./testTreeUtils/findTestItemInTree";

jest.mock("./internal/startTestRun", () => ({ startTestRun: jest.fn() }));

const folderPath = inTestTreeRoot("folder");
const requestPath = inTestTreeRoot("folder/a.bru");

describe("activateRunner", () => {
    beforeEach(() => {
        jest.mocked(startTestRun).mockClear();
    });

    it("adds a created request together with its directories", async () => {
        const { controller, collection, postUpdate } = await setup(
            [],
            CollectionFormat.Bru,
        );
        const request = file(requestPath);
        collection.addItem({
            item: dir(folderPath),
            additionalData: undefined,
        });
        collection.addItem({ item: request, additionalData: undefined });

        await postUpdate(FileChangeType.Created, request);

        expect(getTestTreePaths(controller)).toEqual([
            root,
            folderPath,
            requestPath,
        ]);
    });

    it("recreates the test item of a request, whose sequence has changed", async () => {
        const { controller, getTestItem, replaceItem, postUpdate, resolve } =
            await setup(
                [dir(folderPath), file(requestPath)],
                CollectionFormat.Bru,
            );
        await resolve();
        const modified = new BrunoRequestFile(requestPath, 2);
        replaceItem(modified);

        await postUpdate(FileChangeType.Modified, modified, {
            sequenceChanged: true,
        });

        expect(getTestItem(requestPath)!.sortText).toBe("baa");
        expect(getTestTreePaths(controller)).toEqual([
            root,
            folderPath,
            requestPath,
        ]);
    });

    it("keeps the test item of a request, whose content has changed", async () => {
        const { getTestItem, replaceItem, postUpdate, resolve } = await setup(
            [dir(folderPath), file(requestPath)],
            CollectionFormat.Bru,
        );
        await resolve();
        const testItem = getTestItem(requestPath);
        const modified = file(requestPath);
        replaceItem(modified);

        await postUpdate(FileChangeType.Modified, modified);

        expect(getTestItem(requestPath)).toBe(testItem);
    });

    it("removes the test items of a deleted directory", async () => {
        const directory = dir(folderPath);
        const { controller, collection, postUpdate, resolve } = await setup(
            [directory, file(requestPath)],
            CollectionFormat.Bru,
        );
        await resolve();
        collection.removeTestItemAndDescendants(directory);

        await postUpdate(FileChangeType.Deleted, directory);

        expect(getTestTreePaths(controller)).toEqual([root]);
    });

    it("rebuilds a resolved test tree after the collections have been reloaded (e.g. after a restart of the language server or a refresh in the collection explorer)", async () => {
        const { controller, collection, resolve, reloadCollections } =
            await setup(
                [dir(folderPath), file(requestPath)],
                CollectionFormat.Bru,
            );
        await resolve();
        collection.removeTestItemIfRegistered(requestPath);
        const otherPath = inTestTreeRoot("folder/b.bru");
        collection.addItem({
            item: file(otherPath),
            additionalData: undefined,
        });

        await reloadCollections();

        expect(getTestTreePaths(controller)).toEqual([
            root,
            folderPath,
            otherPath,
        ]);
    });

    it("rebuilds the test tree on a refresh from the test explorer, even if it was not resolved before", async () => {
        const { controller, refresh } = await setup(
            [dir(folderPath), file(requestPath)],
            CollectionFormat.Bru,
        );

        await refresh();

        expect(getTestTreePaths(controller)).toEqual([
            root,
            folderPath,
            requestPath,
        ]);
    });

    it("rebuilds a resolved test tree only once on a refresh from the test explorer", async () => {
        const { controller, collection, resolve, refresh } = await setup(
            [dir(folderPath), file(requestPath)],
            CollectionFormat.Bru,
        );
        await resolve();
        const otherPath = inTestTreeRoot("folder/b.bru");
        collection.addItem({
            item: file(otherPath),
            additionalData: undefined,
        });

        await refresh();

        expect(getTestTreePaths(controller)).toEqual([
            root,
            folderPath,
            requestPath,
            otherPath,
        ]);
    });

    it("does not resolve the test tree due to a reload of the collections", async () => {
        const { controller, reloadCollections } = await setup(
            [dir(folderPath), file(requestPath)],
            CollectionFormat.Bru,
        );

        await reloadCollections();

        // The tree is left as it is, so it only contains the root.
        expect(getTestTreePaths(controller)).toEqual([root]);
    });

    it("runs the item of the test tree, even if the tree was not resolved before", async () => {
        const { getTestItem, runFromExplorer } = await setup(
            [dir(folderPath), file(requestPath)],
            CollectionFormat.Bru,
        );

        await runFromExplorer(requestPath);

        expect(getTestItem(requestPath)).toBeDefined();
        expect(getRunItems()).toEqual([getTestItem(requestPath)]);
        expect(getRunItems()[0]).toBe(getTestItem(requestPath));
    });

    it("runs the current test item, if a watched item was recreated", async () => {
        const { getTestItem, replaceItem, postUpdate, resolve, watch } =
            await setup(
                [dir(folderPath), file(requestPath)],
                CollectionFormat.Bru,
            );
        await resolve();
        const watchedItem = getTestItem(folderPath)!;
        await watch(watchedItem);
        const modified = new BrunoRequestFile(requestPath, 2);
        replaceItem(modified);

        // The directory only has this request, so it is removed from the tree and added again.
        await postUpdate(FileChangeType.Modified, modified, {
            sequenceChanged: true,
        });

        expect(getTestItem(folderPath)).not.toBe(watchedItem);
        expect(getRunItems()[0]).toBe(getTestItem(folderPath));
    });
    it("runs a watched folder only once for several changes in a batch", async () => {
        const otherPath = inTestTreeRoot("folder/b.bru");
        const { getTestItem, postUpdate, resolve, watch } = await setup(
            [dir(folderPath), file(requestPath), file(otherPath)],
            CollectionFormat.Bru,
        );
        await resolve();
        await watch(getTestItem(folderPath)!);

        await postUpdate(FileChangeType.Modified, [
            file(requestPath),
            file(otherPath),
        ]);

        expect(getRunItems()).toEqual([getTestItem(folderPath)]);

        await postUpdate(FileChangeType.Modified, file(requestPath));

        expect(startTestRun).toHaveBeenCalledTimes(2);
    });

    it("runs all affected watched items in the same run", async () => {
        const otherPath = inTestTreeRoot("b.bru");
        const unaffectedPath = inTestTreeRoot("c.bru");
        const { getTestItem, postUpdate, resolve, watch } = await setup(
            [
                dir(folderPath),
                file(requestPath),
                file(otherPath),
                file(unaffectedPath),
            ],
            CollectionFormat.Bru,
        );
        await resolve();
        await watch(getTestItem(folderPath)!);
        await watch(getTestItem(otherPath)!);
        await watch(getTestItem(unaffectedPath)!);

        await postUpdate(FileChangeType.Modified, [
            file(requestPath),
            file(otherPath),
        ]);

        expect(getRunItems()).toEqual([
            getTestItem(folderPath),
            getTestItem(otherPath),
        ]);
    });
    it("runs all tests only once for several changes in a batch", async () => {
        const otherPath = inTestTreeRoot("folder/b.bru");
        const { postUpdate, resolve, watch } = await setup(
            [dir(folderPath), file(requestPath), file(otherPath)],
            CollectionFormat.Bru,
        );
        await resolve();
        await watch();

        await postUpdate(FileChangeType.Modified, [
            file(requestPath),
            file(otherPath),
        ]);

        expect(startTestRun).toHaveBeenCalledTimes(1);
        expect(
            jest.mocked(startTestRun).mock.calls[0][1].include,
        ).toBeUndefined();
    });
});

describe("activateRunner: ranges of request test items", () => {
    let openDocuments: TextDocument[];

    beforeEach(() => {
        openDocuments = [];
        jest.replaceProperty(workspace, "textDocuments", openDocuments);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it.each([
        [CollectionFormat.Bru, "a.bru", "meta {\n  seq: 1\n}\n"],
        [CollectionFormat.Yaml, "a.yml", "info:\n  seq: 1\n"],
    ])(
        "sets the range of a %s request, that is open while the tree is resolved",
        async (format, fileName, content) => {
            const path = inTestTreeRoot(`folder/${fileName}`);
            openDocuments.push(createDocument(path, content));
            const { getTestItem, resolve } = await setup(
                [dir(folderPath), file(path)],
                format,
            );

            await resolve();

            expect(getStartLine(getTestItem(path))).toBe(0);
        },
    );

    it("only sets a range for request items", async () => {
        openDocuments.push(createDocument(requestPath, "meta {\n}\n"));
        const { getTestItem, resolve } = await setup(
            [dir(folderPath), file(requestPath)],
            CollectionFormat.Bru,
        );

        await resolve();

        expect(getTestItem(folderPath)!.range).toBeUndefined();
        expect(getTestItem(root)!.range).toBeUndefined();
    });

    it("sets the range, once the file of a request is opened", async () => {
        const { getTestItem, resolve, openDocument } = await setup(
            [dir(folderPath), file(requestPath)],
            CollectionFormat.Bru,
        );
        await resolve();
        expect(getTestItem(requestPath)!.range).toBeUndefined();

        openDocument(createDocument(requestPath, "meta {\n}\n"));

        expect(getStartLine(getTestItem(requestPath))).toBe(0);
    });

    it("moves the range, when the file is edited", async () => {
        const { getTestItem, resolve, openDocument, changeDocument } =
            await setup(
                [dir(folderPath), file(requestPath)],
                CollectionFormat.Bru,
            );
        await resolve();
        openDocument(createDocument(requestPath, "meta {\n}\n"));

        changeDocument(createDocument(requestPath, "\n\nmeta {\n}\n"));

        expect(getStartLine(getTestItem(requestPath))).toBe(2);
    });

    it("removes the range, while the meta block is missing", async () => {
        const { getTestItem, resolve, openDocument, changeDocument } =
            await setup(
                [dir(folderPath), file(requestPath)],
                CollectionFormat.Bru,
            );
        await resolve();
        openDocument(createDocument(requestPath, "meta {\n}\n"));

        changeDocument(createDocument(requestPath, "met {\n}\n"));

        expect(getTestItem(requestPath)!.range).toBeUndefined();
    });

    it("sets the range of a recreated test item", async () => {
        openDocuments.push(createDocument(requestPath, "meta {\n}\n"));
        const { getTestItem, replaceItem, postUpdate, resolve } = await setup(
            [dir(folderPath), file(requestPath)],
            CollectionFormat.Bru,
        );
        await resolve();
        const previousItem = getTestItem(requestPath);
        const modified = new BrunoRequestFile(requestPath, 2);
        replaceItem(modified);

        await postUpdate(FileChangeType.Modified, modified, {
            sequenceChanged: true,
        });

        expect(getTestItem(requestPath)).not.toBe(previousItem);
        expect(getStartLine(getTestItem(requestPath))).toBe(0);
    });

    it("ignores documents that are not files (e.g. of a diff with a previous revision)", async () => {
        const { getTestItem, resolve, openDocument } = await setup(
            [dir(folderPath), file(requestPath)],
            CollectionFormat.Bru,
        );
        await resolve();

        openDocument(createDocument(requestPath, "meta {\n}\n", "git"));

        expect(getTestItem(requestPath)!.range).toBeUndefined();
    });

    it("resolves the test tree for a file, that is already open on activation (e.g. a restored editor)", async () => {
        openDocuments.push(createDocument(requestPath, "meta {\n}\n"));

        const { getTestItem } = await setup(
            [dir(folderPath), file(requestPath)],
            CollectionFormat.Bru,
        );
        await waitForPendingPromises();

        expect(getStartLine(getTestItem(requestPath))).toBe(0);
    });

    it("builds the test tree only once, if several files are open on activation", async () => {
        const otherPath = inTestTreeRoot("folder/b.bru");
        openDocuments.push(
            createDocument(requestPath, "meta {\n}\n"),
            createDocument(otherPath, "meta {\n}\n"),
        );
        const buildTree = jest.spyOn(
            TestRunnerDataHelper.prototype,
            "addTestTreeItemsForDirectoryAndDescendants",
        );

        const { getTestItem } = await setup(
            [dir(folderPath), file(requestPath), file(otherPath)],
            CollectionFormat.Bru,
        );
        await waitForPendingPromises();

        expect(buildTree).toHaveBeenCalledTimes(1);
        expect(getStartLine(getTestItem(requestPath))).toBe(0);
        expect(getStartLine(getTestItem(otherPath))).toBe(0);
    });

    it("resolves the test tree, once a file of a collection is opened", async () => {
        const { getTestItem, openDocument } = await setup(
            [dir(folderPath), file(requestPath)],
            CollectionFormat.Bru,
        );

        openDocument(createDocument(requestPath, "meta {\n}\n"));
        await waitForPendingPromises();

        expect(getTestItem(requestPath)).toBeDefined();
    });

    it.each([
        ["a file outside of the collections", inTestTreeRoot("a.txt"), "file"],
        ["a document that is not a file", requestPath, "git"],
    ])("does not resolve the test tree for %s", async (_, path, scheme) => {
        const { controller, openDocument } = await setup(
            [dir(folderPath), file(requestPath)],
            CollectionFormat.Bru,
        );

        openDocument(createDocument(path, "meta {\n}\n", scheme));
        await waitForPendingPromises();

        // The tree is left as it is, so it only contains the root.
        expect(getTestTreePaths(controller)).toEqual([root]);
    });
});

/** Activates the test runner for a collection with the given items. */
async function setup(items: CollectionItem[], format: CollectionFormat) {
    const { controller, collection } = createCollectionForTestTree(
        items,
        format,
    );
    const createRunProfile = jest.fn((..._args: unknown[]) => ({}));
    Object.assign(controller, { createRunProfile });

    const subscribers: ((updates: unknown[]) => unknown)[] = [];
    const reloadListeners: (() => void)[] = [];
    const itemProvider = {
        subscribeToUpdates: (callback: (updates: unknown[]) => unknown) =>
            subscribers.push(callback),
        subscribeToReload: (listener: () => void) =>
            reloadListeners.push(listener),
        ensureCacheIsLoaded: () => Promise.resolve(),
        isFileRelevantForCollections: (path: string) => path.endsWith(".bru"),
        refreshCache: () => {
            reloadListeners.forEach((listener) => listener());
            return Promise.resolve();
        },
        getRegisteredCollections: () => [collection],
        getAncestorCollectionForPath: () => collection,
        getRegisteredItemAndCollection: (path: string) => ({
            collection,
            data: collection.getStoredDataForPath(path),
        }),
    } as unknown as TypedCollectionItemProvider;

    let startRunForUri: (e: { uri: Uri; withDialog: boolean }) => unknown;
    const openListeners: ((document: TextDocument) => void)[] = [];
    let changeDocument: (e: TextDocumentChangeEvent) => void = () => {};
    jest.spyOn(workspace, "onDidOpenTextDocument").mockImplementation(
        (listener) => {
            openListeners.push(listener);
            return { dispose: () => {} };
        },
    );
    jest.spyOn(workspace, "onDidChangeTextDocument").mockImplementation(
        (listener) => {
            changeDocument = listener;
            return { dispose: () => {} };
        },
    );

    await activateRunner(
        Object.assign(createExtensionContextStub(), {
            globalStorageUri: Uri.file("/storage"),
        }),
        controller as TestController,
        itemProvider,
        (listener) => {
            startRunForUri = listener;
            return { dispose: () => {} };
        },
    );

    return {
        controller,
        collection,
        openDocument: (document: TextDocument) =>
            openListeners.forEach((listener) => listener(document)),
        changeDocument: (document: TextDocument) =>
            changeDocument({ document } as TextDocumentChangeEvent),
        getTestItem: (path: string) =>
            findTestItemInTree(controller, collection, path),
        replaceItem: (item: CollectionItem) => {
            collection.removeTestItemIfRegistered(item.getPath());
            collection.addItem({ item, additionalData: undefined });
        },
        postUpdate: async (
            updateType: FileChangeType,
            items: CollectionItem | CollectionItem[],
            changedData?: { sequenceChanged: boolean },
        ) => {
            for (const subscriber of subscribers) {
                await subscriber(
                    (Array.isArray(items) ? items : [items]).map((item) => ({
                        collection,
                        data: { item },
                        updateType,
                        changedData,
                    })),
                );
            }
        },
        resolve: async () => {
            await controller.resolveHandler!(undefined);
        },
        reloadCollections: async () => {
            reloadListeners.forEach((listener) => listener());
            // The test tree is rebuilt asynchronously.
            await waitForPendingPromises();
        },
        refresh: async () => {
            await controller.refreshHandler!({} as CancellationToken);
        },
        runFromExplorer: async (path: string) => {
            await startRunForUri({ uri: Uri.file(path), withDialog: false });
        },
        /** Starts a continuous run for the item, or for all tests. */
        watch: async (testItem?: TestItem) => {
            const runHandler = createRunProfile.mock.calls[0][2] as (
                request: unknown,
                cancellation: unknown,
            ) => Promise<void>;

            await runHandler(
                {
                    include: testItem ? [testItem] : undefined,
                    continuous: true,
                },
                { onCancellationRequested: () => {} },
            );
        },
    };
}

function waitForPendingPromises() {
    return new Promise((resolve) => setImmediate(resolve));
}

function createDocument(path: string, content: string, scheme = "file") {
    return {
        uri: { scheme, fsPath: path },
        getText: () => content,
    } as unknown as TextDocument;
}

function getStartLine(testItem: TestItem | undefined) {
    return testItem!.range?.start.line;
}

/** Returns the items of the (single) started test run. */
function getRunItems() {
    const { calls } = jest.mocked(startTestRun).mock;
    expect(calls).toHaveLength(1);

    return (calls[0][1] as TestRunRequest).include!;
}
