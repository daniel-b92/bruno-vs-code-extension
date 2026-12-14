import * as vscode from "vscode";
import { basename } from "path";
import {
    checkIfPathExistsAsync,
    renameItemToMatchSequenceCommand,
} from "@global_shared";
import {
    BrunoTreeItem,
    DialogOptionLabelEnum,
    getSequenceStepFromSettings,
} from "@shared";
import { ExplorerCommandContext } from "./interfaces";
import { withProgressInExplorer } from "../explorerActionHelpers";
import { normalizeSequencesRecursively } from "../normalizeSequencesRecursively";
import { selectSequenceStep } from "../selectSequenceStep";
import { offerSavingSequenceStep } from "../sequenceUtils/offerSavingSequenceStep";
import { removeSequencePrefixesRecursively } from "../sequencePrefixUtils/removeSequencePrefixesRecursively";
import { renameFileOrFolder } from "../renameFileOrFolder";

export function registerSequenceCommands(
    context: ExplorerCommandContext,
): vscode.Disposable[] {
    return [
        registerCommandForNormalizingSequences(context),
        registerCommandForRemovingSequencePrefixes(context),
        registerCommandForRenamingToMatchSequence(context),
    ];
}

function registerCommandForNormalizingSequences({
    treeViewId,
    itemProvider,
    logger,
}: ExplorerCommandContext) {
    return vscode.commands.registerCommand(
        `${treeViewId}.normalizeSequences`,
        async (treeItem: BrunoTreeItem) => {
            if (!treeItem || treeItem.isFile) {
                return;
            }

            const selectedPath = treeItem.getPath();
            const collection =
                itemProvider.getAncestorCollectionForPath(selectedPath);

            if (!collection) {
                vscode.window.showErrorMessage(
                    "Could not find collection for selected item.",
                );
                return;
            }

            const sequenceStep = await selectSequenceStep(
                basename(selectedPath),
                getSequenceStepFromSettings(),
            );

            if (sequenceStep === undefined) {
                return;
            }

            await vscode.window.withProgress(
                {
                    location: { viewId: treeViewId },
                    title: "Normalizing sequences",
                },
                () =>
                    normalizeSequencesRecursively(
                        itemProvider,
                        collection,
                        selectedPath,
                        sequenceStep,
                        logger,
                    ),
            );

            // Not awaited, so that the command does not wait for the user to react to the message.
            void offerSavingSequenceStep(sequenceStep, logger);
        },
    );
}

function registerCommandForRemovingSequencePrefixes(
    context: ExplorerCommandContext,
) {
    const { treeViewId, itemProvider, logger } = context;

    return vscode.commands.registerCommand(
        `${treeViewId}.removeSequencePrefixes`,
        async (treeItem: BrunoTreeItem) => {
            if (!treeItem || treeItem.isFile) {
                return;
            }

            const selectedPath = treeItem.getPath();
            const collection =
                itemProvider.getAncestorCollectionForPath(selectedPath);

            if (!collection) {
                vscode.window.showErrorMessage(
                    "Could not find collection for selected item.",
                );
                return;
            }

            const picked = await vscode.window.showInformationMessage(
                `Remove the sequence prefixes from the names of all requests and folders below '${basename(selectedPath)}'?`,
                { modal: true },
                DialogOptionLabelEnum.Confirm,
            );

            if (picked != DialogOptionLabelEnum.Confirm) {
                return;
            }

            const { renamedCount, skippedCount, failed } =
                await withProgressInExplorer(
                    context,
                    "Removing sequence prefixes",
                    () =>
                        removeSequencePrefixesRecursively(
                            itemProvider,
                            collection,
                            selectedPath,
                            logger,
                        ),
                );

            if (failed) {
                // The error has already been shown.
                return;
            }

            const skippedHint =
                skippedCount == 0
                    ? ""
                    : ` ${skippedCount} item${skippedCount == 1 ? " was" : "s were"} not renamed, because an item with the name without the prefix already exists or the name is reserved.`;

            vscode.window.showInformationMessage(
                renamedCount == 0 && skippedCount == 0
                    ? "No sequence prefixes found."
                    : `Removed the sequence prefix from ${renamedCount} item${renamedCount == 1 ? "" : "s"}.${skippedHint}`,
            );
        },
    );
}

/** Used by the quick fix for names that do not match the sequence of the item. */
function registerCommandForRenamingToMatchSequence(
    context: ExplorerCommandContext,
) {
    const { itemProvider, logger } = context;

    return vscode.commands.registerCommand(
        renameItemToMatchSequenceCommand,
        async (sourcePath: string, targetPath: string, isFile: boolean) => {
            if (
                typeof sourcePath != "string" ||
                typeof targetPath != "string" ||
                typeof isFile != "boolean"
            ) {
                return;
            }

            if (await checkIfPathExistsAsync(targetPath)) {
                vscode.window.showWarningMessage(
                    `Cannot rename to '${basename(targetPath)}', because an item with this name already exists.`,
                );
                return;
            }

            await withProgressInExplorer(
                context,
                `Renaming '${basename(sourcePath)}'`,
                () =>
                    renameFileOrFolder(
                        itemProvider,
                        sourcePath,
                        targetPath,
                        isFile,
                        logger,
                    ),
            );
        },
    );
}
