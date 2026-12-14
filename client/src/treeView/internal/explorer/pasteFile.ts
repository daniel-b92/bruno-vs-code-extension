import { CollectionItem } from "@global_shared";
import { ExplorerCommandContext } from "./commands/interfaces";
import { isOutsideCollections, openFile } from "./explorerActionHelpers";
import { insertFileAndSyncSequencePrefixes } from "./fileUtils/insertFileAndSyncSequencePrefixes";
import { FileInsertionPosition } from "./fileUtils/interfaces";
import { pasteFileOutsideCollections } from "./contextRootUtils/pasteFileOutsideCollections";

/**
 * Writes a copy of the source item to the target path and opens it.
 * @returns Whether the file has been written successfully.
 */
export async function pasteFile(
    context: ExplorerCommandContext,
    sourceItem: CollectionItem,
    targetPath: string,
    insertionPosition: FileInsertionPosition,
    newContent?: string,
) {
    const { itemProvider, cacheSyncingHelper, logger } = context;
    const targetCollection =
        itemProvider.getAncestorCollectionForPath(targetPath);

    if (!targetCollection) {
        if (!isOutsideCollections(context, targetPath)) {
            return false;
        }

        const wasSuccessful = await pasteFileOutsideCollections(
            sourceItem.getPath(),
            targetPath,
            newContent,
        );

        if (wasSuccessful) {
            await openFile(targetPath);
        }

        return wasSuccessful;
    }

    const finalPath = await insertFileAndSyncSequencePrefixes(
        itemProvider,
        sourceItem,
        { newPath: targetPath, insertionPosition },
        newContent,
        logger,
    );

    if (finalPath == undefined) {
        return false;
    }

    // After the new file has been registered in the cache, the explorer should be able to reveal it when opened in the editor.
    await cacheSyncingHelper.waitForFileToBeRegisteredInCache(
        targetCollection.getRootDirectory(),
        finalPath,
    );
    await openFile(finalPath);

    return true;
}
