import { TestController, TestItem } from "vscode";
import { CollectionItemWithSequence } from "@global_shared";
import { TypedCollection } from "@shared";
import { createVsCodeTestItem } from "./createVsCodeTestItem";
import {
    getPathsFromCollectionRoot,
    getTestIdForPath,
} from "./findTestItemInTree";

/**
 * Adds the item and all missing ancestor directories to the test tree. Test items that are already part of the tree are kept.
 *
 * @returns the test item of the tree for the given item, or `undefined` if the item or one of its ancestors is not registered in the collection.
 */
export function addTestItemAndAncestorsToTestTree(
    controller: TestController,
    collection: TypedCollection,
    item: CollectionItemWithSequence,
) {
    if (!collection.getStoredDataForPath(item.getPath())) {
        console.warn(
            `Could not add test item to test tree for data with path '${item.getPath()}'`,
        );
        return undefined;
    }

    let siblings = controller.items;
    let testItem: TestItem | undefined;

    for (const path of getPathsFromCollectionRoot(collection, item.getPath())) {
        testItem = siblings.get(getTestIdForPath(collection, path));

        if (!testItem) {
            const data = collection.getStoredDataForPath(path);

            if (!data) {
                console.warn(
                    `Could not find data for ancestor with path '${path}'`,
                );
                return undefined;
            }

            testItem = createVsCodeTestItem(
                controller,
                data.item,
                collection.getFormat(),
            );
            siblings.add(testItem);
        }

        siblings = testItem.children;
    }

    return testItem;
}
