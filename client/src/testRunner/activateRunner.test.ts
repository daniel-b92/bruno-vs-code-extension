import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { TestController, TestItem, TestRunRequest, Uri } from "vscode";
import {
    BrunoRequestFile,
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
import { findTestItemInTree } from "./testTreeUtils/findTestItemInTree";

jest.mock("./internal/startTestRun", () => ({ startTestRun: jest.fn() }));

const folderPath = inTestTreeRoot("folder");
const requestPath = inTestTreeRoot("folder/a.bru");

describe("activateRunner", () => {
    beforeEach(() => {
        jest.mocked(startTestRun).mockClear();
    });

    it("adds a created request together with its directories", async () => {
        const { controller, collection, postUpdate } = await setup([]);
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
            await setup([dir(folderPath), file(requestPath)]);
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
        const { getTestItem, replaceItem, postUpdate, resolve } = await setup([
            dir(folderPath),
            file(requestPath),
        ]);
        await resolve();
        const testItem = getTestItem(requestPath);
        const modified = file(requestPath);
        replaceItem(modified);

        await postUpdate(FileChangeType.Modified, modified);

        expect(getTestItem(requestPath)).toBe(testItem);
    });

    it("removes the test items of a deleted directory", async () => {
        const directory = dir(folderPath);
        const { controller, collection, postUpdate, resolve } = await setup([
            directory,
            file(requestPath),
        ]);
        await resolve();
        collection.removeTestItemAndDescendants(directory);

        await postUpdate(FileChangeType.Deleted, directory);

        expect(getTestTreePaths(controller)).toEqual([root]);
    });

    it("rebuilds a resolved test tree after a restart of the language server", async () => {
        const { controller, collection, resolve, restartServer } = await setup([
            dir(folderPath),
            file(requestPath),
        ]);
        await resolve();
        collection.removeTestItemIfRegistered(requestPath);
        const otherPath = inTestTreeRoot("folder/b.bru");
        collection.addItem({
            item: file(otherPath),
            additionalData: undefined,
        });

        await restartServer();

        expect(getTestTreePaths(controller)).toEqual([
            root,
            folderPath,
            otherPath,
        ]);
    });

    it("does not resolve the test tree due to a restart of the language server", async () => {
        const { controller, restartServer } = await setup([
            dir(folderPath),
            file(requestPath),
        ]);

        await restartServer();

        // The tree is left as it is, so it only contains the root.
        expect(getTestTreePaths(controller)).toEqual([root]);
    });

    it("runs the item of the test tree, even if the tree was not resolved before", async () => {
        const { getTestItem, runFromExplorer } = await setup([
            dir(folderPath),
            file(requestPath),
        ]);

        await runFromExplorer(requestPath);

        expect(getTestItem(requestPath)).toBeDefined();
        expect(getRunItems()).toEqual([getTestItem(requestPath)]);
        expect(getRunItems()[0]).toBe(getTestItem(requestPath));
    });

    it("runs the current test item, if a watched item was recreated", async () => {
        const { getTestItem, replaceItem, postUpdate, resolve, watch } =
            await setup([dir(folderPath), file(requestPath)]);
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
});

/** Activates the test runner for a collection with the given items. */
async function setup(items: CollectionItem[]) {
    const { controller, collection } = createCollectionForTestTree(items);
    const createRunProfile = jest.fn((..._args: unknown[]) => ({}));
    Object.assign(controller, { createRunProfile });

    const subscribers: ((updates: unknown[]) => unknown)[] = [];
    const restartListeners: (() => void)[] = [];
    const itemProvider = {
        subscribeToUpdates: (callback: (updates: unknown[]) => unknown) =>
            subscribers.push(callback),
        subscribeToReloadAfterServerRestart: (listener: () => void) =>
            restartListeners.push(listener),
        ensureCacheIsLoaded: () => Promise.resolve(),
        getRegisteredCollections: () => [collection],
        getAncestorCollectionForPath: () => collection,
        getRegisteredItemAndCollection: (path: string) => ({
            collection,
            data: collection.getStoredDataForPath(path),
        }),
    } as unknown as TypedCollectionItemProvider;

    let startRunForUri: (e: { uri: Uri; withDialog: boolean }) => unknown;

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
        getTestItem: (path: string) =>
            findTestItemInTree(controller, collection, path),
        replaceItem: (item: CollectionItem) => {
            collection.removeTestItemIfRegistered(item.getPath());
            collection.addItem({ item, additionalData: undefined });
        },
        postUpdate: async (
            updateType: FileChangeType,
            item: CollectionItem,
            changedData?: { sequenceChanged: boolean },
        ) => {
            for (const subscriber of subscribers) {
                await subscriber([
                    {
                        collection,
                        data: { item },
                        updateType,
                        changedData,
                    },
                ]);
            }
        },
        resolve: async () => {
            await controller.resolveHandler!(undefined);
        },
        restartServer: async () => {
            restartListeners.forEach((listener) => listener());
            // The test tree is rebuilt asynchronously.
            await new Promise((resolve) => setImmediate(resolve));
        },
        runFromExplorer: async (path: string) => {
            await startRunForUri({ uri: Uri.file(path), withDialog: false });
        },
        /** Starts a continuous run for the item. */
        watch: async (testItem: TestItem) => {
            const runHandler = createRunProfile.mock.calls[0][2] as (
                request: unknown,
                cancellation: unknown,
            ) => Promise<void>;

            await runHandler(
                { include: [testItem], continuous: true },
                { onCancellationRequested: () => {} },
            );
        },
    };
}

/** Returns the items of the (single) started test run. */
function getRunItems() {
    const { calls } = jest.mocked(startTestRun).mock;
    expect(calls).toHaveLength(1);

    return (calls[0][1] as TestRunRequest).include!;
}
