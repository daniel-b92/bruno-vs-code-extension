import * as vscode from "vscode";
import { basename, dirname, resolve } from "path";
import {
    checkIfPathExistsAsync,
    isPathEqualOrDescendant,
    isRequestFileOrCollectionDirectory,
} from "@global_shared";
import { BrunoTreeItem, TypedCollectionData } from "@shared";
import { ExplorerCommandContext } from "./commands/interfaces";
import {
    isOutsideCollections,
    rejectActionForContextRootFolder,
    rejectInsertionIfNameIsUsedBySibling,
    rejectInsertionIfPathIsTaken,
    requestConfirmationForOverwritingItemIfNeeded,
    withProgressInExplorer,
} from "./explorerActionHelpers";
import { renameFileOrFolder } from "./renameFileOrFolder";
import { moveFolderIntoTargetFolder } from "./folderUtils/moveFolderIntoTargetFolder";
import { FolderDropInsertionOption } from "./folderDropInsertionOptionEnum";
import { moveFileIntoFolder } from "./fileUtils/moveFileIntoFolder";
import { getTargetPathForMovingItem } from "./contextRootUtils/getTargetPathForMovingItem";
import { showErrorMessageForFailedDragAndDrop } from "./showErrorMessageForFailedDragAndDrop";

export class CollectionDragAndDropController implements vscode.TreeDragAndDropController<BrunoTreeItem> {
    constructor(private context: ExplorerCommandContext) {
        this.dropMimeTypes = [
            `application/vnd.code.tree.${context.treeViewId}`,
        ];
    }

    readonly dragMimeTypes = ["text/uri-list"];
    readonly dropMimeTypes: string[];

    handleDrag(
        source: readonly BrunoTreeItem[],
        dataTransfer: vscode.DataTransfer,
        _token: vscode.CancellationToken,
    ) {
        dataTransfer.set("text/uri-list", {
            asString() {
                return Promise.resolve(source[0].getPath());
            },
            asFile() {
                return undefined;
            },
            value: source[0],
        });
    }

    async handleDrop(
        maybeTarget: BrunoTreeItem | undefined,
        dataTransfer: vscode.DataTransfer,
        _token: vscode.CancellationToken,
    ) {
        const transferItem = dataTransfer.get("text/uri-list");

        if (transferItem && maybeTarget) {
            const sourcePath = await transferItem.asString();

            if (
                isOutsideCollections(this.context, sourcePath) ||
                isOutsideCollections(this.context, maybeTarget.getPath())
            ) {
                await this.moveItemWithoutCollectionLogic(
                    sourcePath,
                    maybeTarget,
                );
                return;
            }
        }

        const gatheredData = await this.gatherDataForDroppingItem(
            maybeTarget,
            dataTransfer,
        );

        if (!gatheredData) {
            return;
        }

        const { itemProvider, logger } = this.context;
        const {
            originalItemData: { item: originalItem },
            sourcePath,
            targetCollection,
            target,
        } = gatheredData;
        const originalSequence = isRequestFileOrCollectionDirectory(
            originalItem,
        )
            ? originalItem.getSequence()
            : undefined;

        if (originalItem.isFile()) {
            const newPath = resolve(
                target.isFile ? dirname(target.getPath()) : target.getPath(),
                basename(sourcePath),
            );

            if (
                await rejectInsertionIfNameIsUsedBySibling(
                    targetCollection,
                    originalItem,
                    dirname(newPath),
                    newPath,
                )
            ) {
                return;
            }

            const { proceed, overwrite } =
                await requestConfirmationForOverwritingItemIfNeeded(
                    this.context,
                    sourcePath,
                    newPath,
                    targetCollection,
                );

            if (!proceed) {
                return;
            }

            const itemType = originalItem.getItemType();

            if (originalItem.isFile()) {
                await withProgressInExplorer(
                    this.context,
                    `Moving '${basename(sourcePath)}'`,
                    () =>
                        moveFileIntoFolder(
                            itemProvider,
                            sourcePath,
                            newPath,
                            target,
                            dirname(newPath),
                            itemType,
                            logger,
                            overwrite,
                        ),
                );

                return;
            }
        }

        if (target.isFile) {
            vscode.window.showInformationMessage(
                "Cannot use a file as a target for moving a folder to. Please select a folder instead.",
            );
            return;
        }
        if (isPathEqualOrDescendant(target.getPath(), sourcePath)) {
            vscode.window.showInformationMessage(
                "Cannot use a descendant item as a target for moving a folder to. Please select a different target folder.",
            );
            return;
        }

        if (target.getSequence() === undefined) {
            // If the target does not have a sequence, moving a folder should always cause an insertion into the target folder.
            const newPath = resolve(target.getPath(), basename(sourcePath));

            if (
                await rejectInsertionIfNameIsUsedBySibling(
                    targetCollection,
                    originalItem,
                    target.getPath(),
                    newPath,
                )
            ) {
                return;
            }

            const { proceed, overwrite } =
                await requestConfirmationForOverwritingItemIfNeeded(
                    this.context,
                    sourcePath,
                    newPath,
                    targetCollection,
                );

            if (!proceed) {
                return;
            }

            await withProgressInExplorer(
                this.context,
                `Moving '${basename(sourcePath)}'`,
                () =>
                    moveFolderIntoTargetFolder(
                        itemProvider,
                        sourcePath,
                        target,
                        FolderDropInsertionOption.MoveIntoTargetAsSubfolder,
                        originalSequence,
                        logger,
                        overwrite,
                    ),
            );
            return;
        }

        const pickedOption = await vscode.window.showInformationMessage(
            `Where should the folder '${basename(sourcePath)}' be inserted?`,
            { modal: true },
            ...Object.values(FolderDropInsertionOption),
        );

        if (!pickedOption) {
            return;
        }

        // Overwriting is only offered for moving into the target folder.
        const isMovedIntoTarget =
            pickedOption == FolderDropInsertionOption.MoveIntoTargetAsSubfolder;
        const targetFolder = isMovedIntoTarget
            ? target.getPath()
            : dirname(target.getPath());
        const newPath = resolve(targetFolder, basename(sourcePath));

        if (
            await rejectInsertionIfNameIsUsedBySibling(
                targetCollection,
                originalItem,
                targetFolder,
                isMovedIntoTarget ? newPath : sourcePath,
            )
        ) {
            return;
        }

        const { proceed, overwrite } = isMovedIntoTarget
            ? await requestConfirmationForOverwritingItemIfNeeded(
                  this.context,
                  sourcePath,
                  newPath,
                  targetCollection,
              )
            : {
                  proceed: !(await rejectInsertionIfPathIsTaken(
                      sourcePath,
                      newPath,
                  )),
                  overwrite: false,
              };

        if (!proceed) {
            return;
        }

        await withProgressInExplorer(
            this.context,
            `Moving '${basename(sourcePath)}'`,
            () =>
                moveFolderIntoTargetFolder(
                    itemProvider,
                    sourcePath,
                    target,
                    pickedOption,
                    originalSequence,
                    logger,
                    overwrite,
                ),
        );
    }

    /**
     * Moves an item via drag and drop if the source or the target is located outside of collections.
     * Neither sequences nor `bru.runRequest` paths are adjusted for these moves, and folders are always moved into the target folder.
     */
    private async moveItemWithoutCollectionLogic(
        sourcePath: string,
        target: BrunoTreeItem,
    ) {
        if (
            rejectActionForContextRootFolder(
                this.context,
                sourcePath,
                "moved",
            ) ||
            !(await checkIfPathExistsAsync(target.getPath()))
        ) {
            return;
        }

        const targetPathData = await getTargetPathForMovingItem(sourcePath, {
            path: target.getPath(),
            isFile: target.isFile,
        });

        if (targetPathData.kind == "rejected") {
            vscode.window.showInformationMessage(targetPathData.message);
            return;
        }
        if (targetPathData.kind == "unchanged") {
            return;
        }

        const { newPath, isFile } = targetPathData;
        const { itemProvider, logger } = this.context;
        const sourceCollection =
            itemProvider.getAncestorCollectionForPath(sourcePath);

        if (sourceCollection?.isRootDirectory(sourcePath)) {
            vscode.window.showInformationMessage(
                "Cannot move the root folder of a collection via the collection explorer.",
            );
            return;
        }
        const targetCollection =
            itemProvider.getAncestorCollectionForPath(newPath);

        const { proceed, overwrite } =
            await requestConfirmationForOverwritingItemIfNeeded(
                this.context,
                sourcePath,
                newPath,
                targetCollection,
            );

        if (!proceed) {
            return;
        }

        await withProgressInExplorer(
            this.context,
            `Moving '${basename(sourcePath)}'`,
            async () => {
                const wasSuccessful = await renameFileOrFolder(
                    itemProvider,
                    sourcePath,
                    newPath,
                    isFile,
                    logger,
                    overwrite,
                );

                if (!wasSuccessful) {
                    showErrorMessageForFailedDragAndDrop(sourcePath);
                }
            },
        );
    }

    private async gatherDataForDroppingItem(
        target: BrunoTreeItem | undefined,
        dataTransfer: vscode.DataTransfer,
    ) {
        const transferItem = dataTransfer.get("text/uri-list");

        if (
            !transferItem ||
            !target ||
            !(await checkIfPathExistsAsync(target.getPath()))
        ) {
            return undefined;
        }

        const sourcePath = await transferItem.asString();
        const sourceCollection =
            this.context.itemProvider.getAncestorCollectionForPath(sourcePath);

        if (
            !sourceCollection ||
            !sourceCollection.getStoredDataForPath(sourcePath)
        ) {
            vscode.window.showErrorMessage(
                `An unexpected error occured. Could not determine collection for path '${sourcePath}'.`,
            );
            return undefined;
        }

        const originalItemData = sourceCollection.getStoredDataForPath(
            sourcePath,
        ) as TypedCollectionData;

        const targetCollection =
            this.context.itemProvider.getAncestorCollectionForPath(
                target.getPath(),
            );

        // TODO: Support drag-and-drop between collections with different formats (Bru <-> Yaml).
        // This would require converting the file content and adjusting the file extension.
        if (
            targetCollection &&
            targetCollection.getFormat() != sourceCollection.getFormat()
        ) {
            vscode.window.showErrorMessage(
                `Moving items between collections with different formats (Bru and Yaml) is not supported.`,
            );
            return undefined;
        }

        return {
            originalItemData,
            sourcePath: originalItemData.item.getPath(),
            targetCollection,
            target,
        };
    }
}
