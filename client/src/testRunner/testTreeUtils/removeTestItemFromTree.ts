import { TestController, Uri } from "vscode";
import { TypedCollection } from "@shared";
import {
    findTestItemInTree,
    getPathsFromCollectionRoot,
    getTestIdForPath,
} from "./findTestItemInTree";

/**
 * Removes the test item with the given URI from the test tree.
 *
 * Afterwards, all ancestor directories (except for the collection root) that do not have any test items left are removed as well.
 * This mirrors the structure of a freshly built test tree, which only contains directories with tests.
 *
 * Whether the item is still registered in the collection cache does not matter. It is not required that the item exists in the tree.
 */
export function removeTestItemFromTree(
    controller: TestController,
    collection: TypedCollection,
    itemUri: Uri,
) {
    const paths = getPathsFromCollectionRoot(collection, itemUri.fsPath);

    for (let depth = paths.length - 1; depth >= 0; depth--) {
        const siblings =
            depth == 0
                ? controller.items
                : findTestItemInTree(controller, collection, paths[depth - 1])
                      ?.children;

        if (!siblings) {
            return;
        }

        siblings.delete(getTestIdForPath(collection, paths[depth]));

        // Directories with other test items and the collection root (depth 0) are kept.
        if (siblings.size > 0 || depth == 1) {
            return;
        }
    }
}
