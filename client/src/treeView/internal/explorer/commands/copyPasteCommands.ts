import * as vscode from "vscode";
import { basename, dirname, resolve } from "path";
import { promisify } from "util";
import { readFile } from "fs";
import {
    CollectionItem,
    CollectionItemWithSequence,
    isCollectionItemWithSequence,
    NonBrunoFile,
} from "@global_shared";
import { BrunoTreeItem } from "@shared";
import { ExplorerCommandContext } from "./interfaces";
import {
    isOutsideCollections,
    rejectInsertionIfNameIsUsedBySibling,
    requestConfirmationForOverwritingItemIfNeeded,
} from "../explorerActionHelpers";
import { pasteFile } from "../pasteFile";
import { RequestFileInsertionPositionType } from "../fileUtils/interfaces";

/** Enables the paste command (see `package.json`). */
const contextKeyForPasteOption = "BruAsCode.canPasteFile";

export function registerCopyPasteCommands(
    context: ExplorerCommandContext,
): vscode.Disposable[] {
    const { treeViewId, itemProvider } = context;
    let fileToCopy:
        | { item: CollectionItem | CollectionItemWithSequence; content: string }
        | undefined = undefined;

    return [
        vscode.commands.registerCommand(
            `${treeViewId}.copyFile`,
            async (treeItem: BrunoTreeItem) => {
                const content = await promisify(readFile)(
                    treeItem.getPath(),
                    "utf-8",
                ).catch(() => undefined);

                const dataWithCollection =
                    itemProvider.getRegisteredItemAndCollection(
                        treeItem.getPath(),
                    );

                if (content === undefined) {
                    vscode.window.showErrorMessage(
                        `An unexpected error occured while trying to read the file.`,
                    );
                    return;
                }

                // Files outside of collections are handled like files that are not Bruno specific.
                const sourceItem = dataWithCollection
                    ? dataWithCollection.data.item
                    : isOutsideCollections(context, treeItem.getPath())
                      ? new NonBrunoFile(treeItem.getPath())
                      : undefined;

                if (!sourceItem) {
                    vscode.window.showWarningMessage(
                        "Could not find collection for selected item. Aborting copy operation.",
                    );
                    return;
                }

                const baseItemForCopying:
                    CollectionItem | CollectionItemWithSequence = {
                    getItemType: () => sourceItem.getItemType(),
                    getPath: () => sourceItem.getPath(),
                    isFile: () => sourceItem.isFile(),
                };

                fileToCopy = {
                    content,
                    item: isCollectionItemWithSequence(sourceItem)
                        ? {
                              ...baseItemForCopying,
                              getSequence: () => sourceItem.getSequence(),
                          }
                        : { ...baseItemForCopying },
                };

                await setPasteOptionEnabled(true);
            },
        ),
        vscode.commands.registerCommand(
            `${treeViewId}.pasteFile`,
            async (targetItem: BrunoTreeItem) => {
                if (fileToCopy == undefined) {
                    return;
                }

                const collection = itemProvider.getAncestorCollectionForPath(
                    targetItem.getPath(),
                );
                if (
                    !collection &&
                    !isOutsideCollections(context, targetItem.getPath())
                ) {
                    vscode.window.showWarningMessage(
                        "Could not find collection for selected item. Aborting paste operation.",
                    );
                    return;
                }

                const { item: sourceItem, content: newContent } = fileToCopy;
                const targetFolder = targetItem.isFile
                    ? dirname(targetItem.getPath())
                    : targetItem.getPath();
                const targetPath = resolve(
                    targetFolder,
                    basename(sourceItem.getPath()),
                );

                const { proceed } =
                    await requestConfirmationForOverwritingItemIfNeeded(
                        context,
                        sourceItem.getPath(),
                        targetPath,
                        collection,
                        true,
                    );

                if (!proceed) {
                    return;
                }

                if (
                    await rejectInsertionIfNameIsUsedBySibling(
                        collection,
                        sourceItem,
                        targetFolder,
                        targetPath,
                    )
                ) {
                    return;
                }

                const wasSuccessful = await pasteFile(
                    context,
                    sourceItem,
                    targetPath,
                    targetItem.isFile
                        ? {
                              item: targetItem,
                              type: RequestFileInsertionPositionType.AfterFile,
                          }
                        : RequestFileInsertionPositionType.Folder,
                    newContent,
                );
                if (wasSuccessful) {
                    fileToCopy = undefined;
                    await setPasteOptionEnabled(false);
                }
            },
        ),
    ];
}

function setPasteOptionEnabled(enabled: boolean) {
    return vscode.commands.executeCommand(
        "setContext",
        contextKeyForPasteOption,
        enabled,
    );
}
