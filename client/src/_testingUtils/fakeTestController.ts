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

    replace(items: FakeTestItem[]) {
        this.items.clear();
        items.forEach((item) => this.add(item));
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

/** Items for directories need `canResolveChildren` to be set, like the test runner does it. */
export function createFakeTestItem(path: string, canResolveChildren = false) {
    const uri = Uri.file(path);

    return buildTestItem(uri.toString(), path, uri, canResolveChildren);
}

/** The `createTestRun` method returns a new fake test run for every call. */
export function createFakeTestController() {
    return {
        items: new FakeTestItemCollection(),
        createTestItem: (id: string, label: string, uri: Uri) =>
            buildTestItem(id, label, uri),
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
 * Creates a collection with the given items (in addition to the root directory).
 * The test tree only contains the root directory.
 */
export function createCollectionForTestTree(
    items: CollectionItem[],
    format: CollectionFormat,
) {
    const collection = new Collection<undefined>(
        new CollectionDirectory(testTreeRoot),
        undefined,
        [],
        format,
    );

    items.forEach((item) =>
        collection.addItem({ item, additionalData: undefined }),
    );

    const controller = createFakeTestController();
    controller.items.add(createFakeTestItem(testTreeRoot, true));

    return {
        controller,
        collection: collection as unknown as TypedCollection &
            Collection<undefined>,
    };
}

/**
 * Like `createCollectionForTestTree`, but for a Bru collection, and the test tree contains all items.
 * The test items are linked to their parents like the test runner does it, so parent directories have to be listed before their content.
 */
export function createTestTree(items: CollectionItem[]) {
    const tree = createCollectionForTestTree(items, CollectionFormat.Bru);
    const testItems = new Map([
        [testTreeRoot, tree.controller.items.get(createTestId(testTreeRoot))!],
    ]);
    const getTestItem = (path: string) => testItems.get(path)!;

    for (const item of items) {
        const testItem = createFakeTestItem(item.getPath(), !item.isFile());
        testItems.set(item.getPath(), testItem);
        getTestItem(dirname(item.getPath())).children.add(testItem);
    }

    return { ...tree, getTestItem };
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

function buildTestItem(
    id: string,
    label: string,
    uri: Uri,
    canResolveChildren = false,
) {
    return {
        id,
        label,
        uri,
        canResolveChildren,
        busy: false,
        children: new FakeTestItemCollection(),
    } as unknown as TestItem;
}

function createTestId(path: string) {
    return Uri.file(path).toString();
}
