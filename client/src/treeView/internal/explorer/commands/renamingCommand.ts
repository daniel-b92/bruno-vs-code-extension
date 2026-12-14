import * as vscode from "vscode";
import { basename, dirname, extname, resolve } from "path";
import {
    getFileExtensionForFormat,
    getFolderSettingsFilePath,
    BrunoFileType,
    isCollectionItemWithSequence,
    CollectionFormat,
    getBrunoJsonFilePath,
    canSequenceBeUsedAsPrefix,
    getSequencePrefix,
    isReservedPath,
} from "@global_shared";
import {
    BrunoTreeItem,
    removeConfigForCollection,
    shouldPrefixNamesWithSequence,
} from "@shared";
import { ExplorerCommandContext } from "./interfaces";
import {
    getSiblingNamesForValidatingNewName,
    isOutsideCollections,
    rejectActionForContextRootFolder,
    withProgressInExplorer,
} from "../explorerActionHelpers";
import {
    removeEnteredSequencePrefix,
    validateNewNameForRenaming,
} from "../validateNewNameForRenaming";
import { replaceItemName } from "../fileUtils/replaceItemName";
import { replaceNameInBrunoJson } from "../fileUtils/replaceNameInBrunoJson";
import { renameFileOrFolder } from "../renameFileOrFolder";
import { getNameWithoutSequencePrefix } from "../sequencePrefixUtils/getNameWithoutSequencePrefix";
import { canNameHaveSequencePrefix } from "../sequencePrefixUtils/canNameHaveSequencePrefix";

export function registerRenamingCommands(
    context: ExplorerCommandContext,
): vscode.Disposable[] {
    const { treeViewId, itemProvider, logger } = context;

    return [
        vscode.commands.registerCommand(
            `${treeViewId}.renameItem`,
            async (treeItem: BrunoTreeItem) => {
                const originalPath = treeItem.getPath();
                const isFile = treeItem.isFile;

                if (
                    rejectActionForContextRootFolder(
                        context,
                        originalPath,
                        "renamed",
                    )
                ) {
                    return;
                }

                // If names are prefixed with their sequence, the full name is shown, but the prefix cannot be changed.
                // Only the items that `syncSequencePrefixes` adds a prefix to have one (e.g. not the collection root folder).
                const registeredData =
                    itemProvider.getRegisteredItemAndCollection(originalPath);
                const registeredItem = registeredData?.data.item;
                const registeredSequence =
                    registeredItem &&
                    isCollectionItemWithSequence(registeredItem) &&
                    canNameHaveSequencePrefix(registeredItem) &&
                    !registeredData.collection.isRootDirectory(originalPath) &&
                    !isReservedPath(
                        registeredData.collection,
                        originalPath,
                        isFile,
                    )
                        ? registeredItem.getSequence()
                        : undefined;
                const sequencePrefix =
                    shouldPrefixNamesWithSequence() &&
                    registeredSequence !== undefined &&
                    canSequenceBeUsedAsPrefix(registeredSequence)
                        ? getSequencePrefix(registeredSequence)
                        : undefined;
                // If the current name does not start with the right prefix yet, it gets it when renaming the item.
                const displayedNameWithoutPrefix =
                    registeredItem === undefined || sequencePrefix === undefined
                        ? basename(originalPath)
                        : await getNameWithoutSequencePrefix(registeredItem);
                const displayedName = `${sequencePrefix ?? ""}${displayedNameWithoutPrefix}`;
                // Also needed for items without a prefix, since their name could only differ in the prefix from the one of a sibling with a prefix.
                const siblingNamesWithoutPrefix =
                    await getSiblingNamesForValidatingNewName(
                        context,
                        dirname(originalPath),
                        { isFile, excludedPath: originalPath },
                    );

                // Only the actual name is preselected, without the prefix and the file extension.
                const selectionStart = sequencePrefix?.length ?? 0;
                const selectedName = isFile
                    ? basename(
                          displayedNameWithoutPrefix,
                          extname(originalPath),
                      )
                    : displayedNameWithoutPrefix;

                const newItemName = await vscode.window.showInputBox({
                    title: `Rename ${isFile ? "file" : "folder"} '${basename(
                        originalPath,
                    )}'`,
                    value: displayedName,
                    validateInput: (enteredName: string) =>
                        validateNewNameForRenaming(
                            enteredName,
                            originalPath,
                            sequencePrefix,
                            siblingNamesWithoutPrefix,
                        ),
                    valueSelection: [
                        selectionStart,
                        selectionStart + selectedName.length,
                    ],
                });

                if (newItemName == undefined) {
                    return;
                }

                // The name stored in the file never contains the sequence prefix.
                const newItemNameWithoutPrefix = removeEnteredSequencePrefix(
                    newItemName,
                    sequencePrefix,
                );
                const newPath = resolve(dirname(originalPath), newItemName);

                const itemDataWithcollection =
                    itemProvider.getRegisteredItemAndCollection(originalPath);

                if (!itemDataWithcollection) {
                    if (isOutsideCollections(context, originalPath)) {
                        await withProgressInExplorer(
                            context,
                            `Renaming '${basename(originalPath)}'`,
                            () =>
                                renameFileOrFolder(
                                    itemProvider,
                                    originalPath,
                                    newPath,
                                    isFile,
                                    logger,
                                ),
                        );
                        return;
                    }

                    vscode.window.showWarningMessage(
                        "Could not find collection for selected item. Aborting renaming operation.",
                    );
                    return;
                }

                const {
                    collection: oldCollection,
                    data: { item: oldItem },
                } = itemDataWithcollection;
                const isCollectionRootFolder =
                    oldCollection.isRootDirectory(originalPath);
                const isRequestFile =
                    isFile &&
                    oldItem.getItemType() == BrunoFileType.RequestFile;

                await withProgressInExplorer(
                    context,
                    `Renaming '${basename(originalPath)}'`,
                    async () => {
                        const renamed = await renameFileOrFolder(
                            itemProvider,
                            originalPath,
                            newPath,
                            isFile,
                            logger,
                        );

                        if (!renamed) {
                            return;
                        }

                        if (isRequestFile) {
                            await replaceItemName(
                                newPath,
                                newItemNameWithoutPrefix.replace(
                                    getFileExtensionForFormat(
                                        oldCollection.getFormat(),
                                    ),
                                    "",
                                ),
                                oldItem.getItemType(),
                                oldCollection.getFormat(),
                            );
                            return;
                        }

                        if (!isFile) {
                            const folderSettingsPath =
                                await getFolderSettingsFilePath(
                                    isCollectionRootFolder,
                                    newPath,
                                    oldCollection.getFormat(),
                                );

                            if (folderSettingsPath) {
                                await replaceItemName(
                                    folderSettingsPath,
                                    newItemNameWithoutPrefix,
                                    oldItem.getItemType(),
                                    oldCollection.getFormat(),
                                );
                            }

                            if (
                                isCollectionRootFolder &&
                                oldCollection.getFormat() ==
                                    CollectionFormat.Bru
                            ) {
                                await replaceNameInBrunoJson(
                                    getBrunoJsonFilePath(newPath),
                                    newItemName,
                                );
                            }

                            if (isCollectionRootFolder) {
                                await removeConfigForCollection(originalPath);
                            }
                        }
                    },
                );
            },
        ),
    ];
}
