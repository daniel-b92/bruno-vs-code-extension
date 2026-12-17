import { TestController, TestItem, Uri } from "vscode";
import { dirname } from "path";
import { TypedCollection } from "@shared";
import { getTestId } from "./testTreeHelper";

/**
 * Returns the test item of the test tree for the given path of an item within the collection.
 * The instances in the tree are the only ones that VS Code shows the state of.
 */
export function findTestItemInTree(
    controller: TestController,
    collection: TypedCollection,
    itemPath: string,
) {
    let siblings = controller.items;
    let testItem: TestItem | undefined;

    for (const path of getPathsFromCollectionRoot(collection, itemPath)) {
        testItem = siblings.get(getTestIdForPath(collection, path));

        if (!testItem) {
            return undefined;
        }

        siblings = testItem.children;
    }

    return testItem;
}

/** Returns the paths from the collection root to the given path (both included). */
export function getPathsFromCollectionRoot(
    collection: TypedCollection,
    itemPath: string,
) {
    const paths = [itemPath];
    let currentPath = itemPath;

    while (
        !collection.isRootDirectory(currentPath) &&
        dirname(currentPath) != currentPath
    ) {
        currentPath = dirname(currentPath);
        paths.unshift(currentPath);
    }

    return paths;
}

/** The ID is based on the path of the registered item (if there is one), as the given path could be spelled differently. */
export function getTestIdForPath(collection: TypedCollection, path: string) {
    return getTestId(
        Uri.file(collection.getStoredDataForPath(path)?.item.getPath() ?? path),
    );
}
