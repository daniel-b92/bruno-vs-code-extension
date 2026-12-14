import * as vscode from "vscode";
import { dirname } from "path";
import { promisify } from "util";
import { rm } from "fs";
import {
    BrunoTreeItem,
    DialogOptionLabelEnum,
    removeConfigForCollection,
} from "@shared";
import { ExplorerCommandContext } from "./interfaces";
import {
    isOutsideCollections,
    rejectActionForContextRootFolder,
} from "../explorerActionHelpers";
import { closeTabsRelatedToItem } from "../closeTabsRelatedToItem";
import { getDeleteConfirmationMessage } from "../getDeleteConfirmationMessage";
import { deleteItemOutsideCollections } from "../contextRootUtils/deleteItemOutsideCollections";
import { getSequencesBeforeChange } from "../sequencePrefixUtils/getSequencesBeforeChange";
import { getFolderWithItemsAffectedByFile } from "../sequencePrefixUtils/getFolderWithItemsAffectedByFile";
import { updateSequencesAfterDeletingItem } from "../updateSequencesAfterDeletingItem";

export function registerDeletingCommands(
    context: ExplorerCommandContext,
): vscode.Disposable[] {
    const { treeViewId, itemProvider, logger } = context;

    return [
        vscode.commands.registerCommand(
            `${treeViewId}.deleteItem`,
            async (treeItem: BrunoTreeItem) => {
                const path = treeItem.getPath();

                const itemDataWithCollection =
                    itemProvider.getRegisteredItemAndCollection(path);

                if (!itemDataWithCollection) {
                    if (
                        isOutsideCollections(context, path) &&
                        !rejectActionForContextRootFolder(
                            context,
                            path,
                            "deleted",
                        )
                    ) {
                        await deleteItemOutsideCollections(
                            treeItem,
                            DialogOptionLabelEnum.Confirm,
                        );
                    }
                    return;
                }

                const {
                    collection,
                    data: { item },
                } = itemDataWithCollection;

                const itemType = item.getItemType();

                const picked = await vscode.window.showInformationMessage(
                    getDeleteConfirmationMessage(
                        `${treeItem.label}`,
                        path,
                        itemType,
                        collection,
                    ),
                    { modal: true },
                    DialogOptionLabelEnum.Confirm,
                );
                if (picked != DialogOptionLabelEnum.Confirm) {
                    return;
                }

                const parentFolder = treeItem.isFile
                    ? getFolderWithItemsAffectedByFile(
                          itemProvider,
                          path,
                          itemType,
                      )
                    : dirname(path);
                const previousSequences = await getSequencesBeforeChange(
                    itemProvider,
                    parentFolder ? [parentFolder] : [],
                );

                await promisify(rm)(path, {
                    recursive: treeItem.isFile ? false : true,
                });
                // Before renumbering, because a remaining item can be renamed to the path of the deleted one then.
                await closeTabsRelatedToItem(treeItem);

                if (collection.isRootDirectory(path)) {
                    await removeConfigForCollection(path);
                    return;
                }

                // ToDo: Replace usage of item provider in called utility functions with passing collection as a parameter directly.
                await updateSequencesAfterDeletingItem(
                    itemProvider,
                    { path, itemType, sequence: treeItem.getSequence() },
                    parentFolder,
                    previousSequences,
                    logger,
                );
            },
        ),
    ];
}
