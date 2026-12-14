import * as vscode from "vscode";
import { dirname } from "path";
import { promisify } from "util";
import { cp } from "fs";
import { BrunoTreeItem } from "@shared";
import { ExplorerCommandContext } from "./interfaces";
import { isOutsideCollections, openFile } from "../explorerActionHelpers";
import { pasteFile } from "../pasteFile";
import { getPathForDuplicatedItem } from "../getPathForDuplicatedItem";
import { updateSettingsFileOfDuplicatedFolder } from "../folderUtils/updateSettingsFileOfDuplicatedFolder";
import { RequestFileInsertionPositionType } from "../fileUtils/interfaces";
import { duplicateItemOutsideCollections } from "../contextRootUtils/duplicateItemOutsideCollections";
import { syncSequencePrefixes } from "../sequencePrefixUtils/syncSequencePrefixes";
import {
    addSequenceOfCopiedItem,
    getSequencesBeforeChange,
} from "../sequencePrefixUtils/getSequencesBeforeChange";
import { getCheckForNamesOfDuplicatedItem } from "../sequencePrefixUtils/getCheckForNamesOfDuplicatedItem";

export function registerDuplicatingCommands(
    context: ExplorerCommandContext,
): vscode.Disposable[] {
    return [
        registerCommandForDuplicatingFile(context),
        registerCommandForDuplicatingFolder(context),
    ];
}

function registerCommandForDuplicatingFile(context: ExplorerCommandContext) {
    const { treeViewId, itemProvider } = context;

    return vscode.commands.registerCommand(
        `${treeViewId}.duplicateFile`,
        async (treeItem: BrunoTreeItem) => {
            const targetPath = await getAvailablePathForDuplicate(
                context,
                treeItem.getPath(),
            );
            const sourceDataAndCollection =
                itemProvider.getRegisteredItemAndCollection(treeItem.getPath());

            if (!sourceDataAndCollection) {
                if (
                    targetPath &&
                    isOutsideCollections(context, treeItem.getPath())
                ) {
                    if (
                        await duplicateItemOutsideCollections(
                            treeItem.getPath(),
                            targetPath,
                        )
                    ) {
                        await openFile(targetPath);
                    }
                    return;
                }

                vscode.window.showWarningMessage(
                    "Could not find collection for selected item. Aborting duplicate operation.",
                );
                return;
            }

            if (targetPath) {
                await pasteFile(
                    context,
                    sourceDataAndCollection.data.item,
                    targetPath,
                    {
                        item: sourceDataAndCollection.data.additionalData
                            .treeItem,
                        type: RequestFileInsertionPositionType.AfterFile,
                    },
                );
            }
        },
    );
}

function registerCommandForDuplicatingFolder(context: ExplorerCommandContext) {
    const { treeViewId, itemProvider, logger } = context;

    return vscode.commands.registerCommand(
        `${treeViewId}.duplicateFolder`,
        async (item: BrunoTreeItem) => {
            const originalPath = item.getPath();

            const collection =
                itemProvider.getAncestorCollectionForPath(originalPath);

            const newFolderPath = await getAvailablePathForDuplicate(
                context,
                originalPath,
            );

            if (
                newFolderPath === undefined ||
                (!collection && !isOutsideCollections(context, originalPath))
            ) {
                vscode.window.showErrorMessage(`An unexpected error occured.`);
                return;
            }

            if (!collection) {
                await duplicateItemOutsideCollections(
                    originalPath,
                    newFolderPath,
                );
                return;
            }

            const previousSequences = await getSequencesBeforeChange(
                itemProvider,
                [dirname(newFolderPath)],
            );

            await promisify(cp)(
                item.getPath(),
                newFolderPath,
                // @ts-expect-error The TS server somehow does not understand
                // that there is a `cp` function with up to 4 parameters when using `promisify`.
                {
                    recursive: true,
                },
            );

            await updateSettingsFileOfDuplicatedFolder(
                itemProvider,
                originalPath,
                newFolderPath,
            );
            await syncSequencePrefixes(itemProvider, [dirname(newFolderPath)], {
                logger,
                previousSequences: addSequenceOfCopiedItem(
                    previousSequences,
                    originalPath,
                    newFolderPath,
                ),
                // The files of the duplicated folder are usually not cached yet, but may call requests that are renamed by the sync.
                uncachedItemPaths: [newFolderPath],
            });
        },
    );
}

async function getAvailablePathForDuplicate(
    { itemProvider }: ExplorerCommandContext,
    originalPath: string,
) {
    const registeredData =
        itemProvider.getRegisteredItemAndCollection(originalPath);

    return await getPathForDuplicatedItem(
        originalPath,
        registeredData &&
            (await getCheckForNamesOfDuplicatedItem(
                registeredData.collection,
                registeredData.data.item,
            )),
    );
}
