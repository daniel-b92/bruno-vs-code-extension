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
    if (!isRequestFileOrCollectionDirectory(item)) {
        return undefined;
    }
    const sequence = item.getSequence();
    if (!sequence || !Number.isInteger(sequence) || sequence < 0) {
        return undefined;
    }

    // Compare digit counts before digits so that 9 sorts before 10. BigInt
    // avoids exponential notation, even for the largest numbers (309 digits).
    const digits = BigInt(sequence).toString();
    const prefix = item instanceof CollectionDirectory ? "a" : "b";
    return prefix + digits.length.toString().padStart(3, "0") + ":" + digits;
}
