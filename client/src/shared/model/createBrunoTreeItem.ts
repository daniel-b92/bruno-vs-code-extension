import {
    CollectionItem,
    isCollectionItemWithTags,
    isRequestFileOrCollectionDirectory,
} from "@global_shared";
import { BrunoTreeItem } from "./brunoTreeItem";
import { getIconForItem } from "./getIconForItem";

/** Creates the element of the collection explorer for an item of a collection. */
export function createBrunoTreeItem(
    item: CollectionItem,
    isCollectionRoot: boolean,
    isCollectionRootFile: boolean,
) {
    return new BrunoTreeItem(
        item.getPath(),
        item.isFile(),
        isCollectionRoot,
        isRequestFileOrCollectionDirectory(item)
            ? item.getSequence()
            : undefined,
        isCollectionItemWithTags(item) ? item.getTags() : undefined,
        getIconForItem(item, isCollectionRootFile, isCollectionRoot),
    );
}
