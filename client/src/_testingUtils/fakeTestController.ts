import { jest } from "@jest/globals";
import { TestController, TestItem, TestRun, Uri } from "vscode";
import { dirname, join } from "path";
import {
    BrunoRequestFile,
    Collection,
    CollectionDirectory,
    CollectionFormat,
    CollectionItem,
} from "@global_shared";
import { absolutePath } from "@global_shared/_testingUtils";
import { TypedCollection } from "@shared";

export const testTreeRoot = absolutePath("collection");

/** Returns the path of an item within the root of the test tree. */
export function inTestTreeRoot(relativePath: string) {
    return join(testTreeRoot, relativePath);
}

type FakeTestItem = TestItem & {
    children: FakeTestItemCollection;
    parentCollection?: FakeTestItemCollection;
};

/**
 * Minimal stand-in for `TestItemCollection`.
 * Like in VS Code, an item can only be part of one collection, so adding it to a collection removes it from its previous one.
 */
class FakeTestItemCollection {
    private items = new Map<string, FakeTestItem>();

    get size() {
        return this.items.size;
    }

    add(item: FakeTestItem) {
        if (item.parentCollection != this) {
            item.parentCollection?.delete(item.id);
        }

        item.parentCollection = this;
        this.items.set(item.id, item);
    }

    delete(id: string) {
        this.items.delete(id);
    }

    get(id: string) {
        return this.items.get(id);
    }

    forEach(callback: (item: FakeTestItem) => void) {
        this.items.forEach((item) => callback(item));
    }

    [Symbol.iterator]() {
        return this.items.entries();
    }
}

export function createFakeUri(path: string) {
    return {
        fsPath: path,
        toString: () => `file://${path}`,
    } as unknown as Uri;
}

/** Items for directories need `canResolveChildren` to be set, like the test runner does it. */
export function createFakeTestItem(path: string, canResolveChildren = false) {
    const uri = createFakeUri(path);

    return {
        id: uri.toString(),
        label: path,
        uri,
        canResolveChildren,
        busy: false,
        children: new FakeTestItemCollection(),
    } as unknown as TestItem;
}

/** The `createTestRun` method returns a new fake test run for every call. */
export function createFakeTestController() {
    return {
        items: new FakeTestItemCollection(),
        createTestRun: jest.fn((_request: unknown, _name?: string) =>
            createFakeTestRun(),
        ),
    } as unknown as TestController;
}

/** A test run, whose methods are all mocks, so that the calls can be checked. */
export function createFakeTestRun() {
    return {
        enqueued: jest.fn(),
        started: jest.fn(),
        passed: jest.fn(),
        failed: jest.fn(),
        skipped: jest.fn(),
        appendOutput: jest.fn(),
        end: jest.fn(),
    } as unknown as TestRun;
}

export function createDirectoryItem(path: string) {
    return new CollectionDirectory(path);
}

export function createRequestFileItem(path: string) {
    return new BrunoRequestFile(path, 1);
}

/**
 * Creates a collection with the given items (in addition to the root directory), which have test items as additional data.
 * The test tree only contains the root directory.
 */
export function createCollectionWithTestItems(items: CollectionItem[]) {
    const collection = new Collection<{ testItem: TestItem }>(
        new CollectionDirectory(testTreeRoot),
        { testItem: createFakeTestItem(testTreeRoot, true) },
        [],
        CollectionFormat.Bru,
    );

    items.forEach((item) =>
        collection.addItem({
            item,
            additionalData: {
                testItem: createFakeTestItem(item.getPath(), !item.isFile()),
            },
        }),
    );

    const getTestItem = (path: string) =>
        collection.getStoredDataForPath(path)!.additionalData.testItem;

    const controller = createFakeTestController();
    controller.items.add(getTestItem(testTreeRoot));

    return {
        controller,
        collection: collection as unknown as TypedCollection &
            Collection<{ testItem: TestItem }>,
        getTestItem,
    };
}

/**
 * Like `createCollectionWithTestItems`, but the test tree contains all items.
 * The test items are linked to their parents like the test runner does it, so parent directories have to be listed before their content.
 */
export function createTestTree(items: CollectionItem[]) {
    const tree = createCollectionWithTestItems(items);

    for (const item of items) {
        tree.getTestItem(dirname(item.getPath())).children.add(
            tree.getTestItem(item.getPath()),
        );
    }

    return tree;
}

/** Returns the paths of all items in the tree (depth first). */
export function getTestTreePaths(controller: TestController) {
    const collect = (items: TestController["items"]) => {
        const paths: string[] = [];
        items.forEach((item) =>
            paths.push(item.uri!.fsPath, ...collect(item.children)),
        );

        return paths;
    };

    return collect(controller.items);
}
