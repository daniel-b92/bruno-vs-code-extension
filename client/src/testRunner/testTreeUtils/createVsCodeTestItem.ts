import { TestController, Uri } from "vscode";
import {
    CollectionDirectory,
    CollectionFormat,
    CollectionItem,
    isCollectionItemWithTags,
    isRequestFile,
    isRequestFileOrCollectionDirectory,
} from "@global_shared";
import { getTestId, getTestLabel } from "./testTreeHelper";
import { setRangeFromOpenDocument } from "./testItemRange";

/** Creates the test item for a collection item. It is not added to the test tree. */
export function createVsCodeTestItem(
    controller: TestController,
    item: CollectionItem,
    format: CollectionFormat,
) {
    const uri = Uri.file(item.getPath());
    const testItem = controller.createTestItem(
        getTestId(uri),
        getTestLabel(uri),
        uri,
    );

    testItem.canResolveChildren = !item.isFile();
    testItem.sortText = getSortText(item);

    if (isCollectionItemWithTags(item) && item.getTags()) {
        testItem.description = "tags: (".concat(
            (item.getTags() as string[]).map((t) => `'${t}'`).join(","),
            ")",
        );
    }

    if (isRequestFile(item)) {
        setRangeFromOpenDocument(testItem, item.getPath(), format);
    }

    return testItem;
}

function getSortText(item: CollectionItem) {
    return isRequestFileOrCollectionDirectory(item) && item.getSequence()
        ? (item instanceof CollectionDirectory ? "" : "b").concat(
              new Array((item.getSequence() as number) + 1).join("a"),
          )
        : undefined;
}
