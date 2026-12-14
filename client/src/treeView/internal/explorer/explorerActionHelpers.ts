import * as vscode from "vscode";
import { basename, dirname } from "path";
import {
    CollectionItem,
    checkIfPathExistsAsync,
    normalizePath,
} from "@global_shared";
import {
    DialogOptionLabelEnum,
    TypedCollection,
    shouldPrefixNamesWithSequence,
} from "@shared";
import { ExplorerCommandContext } from "./commands/interfaces";
import { getMessageForNameUsedBySibling } from "./validateEnteredName";
import { validateNewItemNameIsUnique } from "./validateNewItemNameIsUnique";
import { getNameUsedBySiblingOfInsertedItem } from "./sequencePrefixUtils/getNameUsedBySiblingOfInsertedItem";
import { getSiblingNamesWithoutSequencePrefix } from "./sequencePrefixUtils/getSiblingNamesWithoutSequencePrefix";

/**
 * Whether the item is located in an additional context root (and not in a collection).
 * Only the path is checked, since e.g. drag and drop and pasting only provide paths.
 */
export function isOutsideCollections(
    {
        itemProvider,
        contextRootProvider,
    }: Pick<ExplorerCommandContext, "itemProvider" | "contextRootProvider">,
    path: string,
) {
    return (
        !itemProvider.getAncestorCollectionForPath(path) &&
        contextRootProvider.findContextRootForPath(path) !== undefined
    );
}

/** Overwriting a sibling whose name only differs in the sequence prefix is not offered, since it has another sequence. */
export async function rejectInsertionIfNameIsUsedBySibling(
    targetCollection: TypedCollection | undefined,
    sourceItem: CollectionItem,
    targetFolder: string,
    /** See `getNameUsedBySiblingOfInsertedItem`. */
    replacedPath: string,
) {
    const usedName =
        targetCollection &&
        (await getNameUsedBySiblingOfInsertedItem(
            targetCollection,
            sourceItem,
            targetFolder,
            replacedPath,
        ));

    if (usedName === undefined) {
        return false;
    }

    vscode.window.showErrorMessage(
        `${getMessageForNameUsedBySibling(usedName)} in '${basename(targetFolder)}'.`,
    );
    return true;
}

export async function rejectInsertionIfPathIsTaken(
    sourcePath: string,
    newPath: string,
) {
    const message = await validateNewItemNameIsUnique(newPath, sourcePath);

    if (message === undefined) {
        return false;
    }

    vscode.window.showErrorMessage(
        `${message} in '${basename(dirname(newPath))}'.`,
    );
    return true;
}

export function rejectActionForContextRootFolder(
    {
        contextRootProvider,
    }: Pick<ExplorerCommandContext, "contextRootProvider">,
    path: string,
    action: string,
) {
    if (!contextRootProvider.isTopLevelContextRoot(path)) {
        return false;
    }

    vscode.window.showInformationMessage(
        `The folder of an additional context root cannot be ${action} in the collection explorer.`,
    );
    return true;
}

/** Shows the progress bar of the collection explorer while the task is running. */
export function withProgressInExplorer<T>(
    { treeViewId }: Pick<ExplorerCommandContext, "treeViewId">,
    title: string,
    task: () => Promise<T>,
) {
    return vscode.window.withProgress(
        { location: { viewId: treeViewId }, title },
        task,
    );
}

/**
 * The names that a new or renamed item must not use, because they would only differ in the sequence prefix from the ones of its siblings (see `getSiblingNamesWithoutSequencePrefix`).
 * Empty if names are not prefixed with sequences.
 */
export async function getSiblingNamesForValidatingNewName(
    { itemProvider }: Pick<ExplorerCommandContext, "itemProvider">,
    parentFolderPath: string,
    options: { isFile: boolean; excludedPath?: string },
) {
    const collection =
        itemProvider.getAncestorCollectionForPath(parentFolderPath);

    return shouldPrefixNamesWithSequence() && collection !== undefined
        ? await getSiblingNamesWithoutSequencePrefix(
              collection,
              parentFolderPath,
              options,
          )
        : [];
}

/**
 * @returns Whether to proceed with the operation, and whether the user has agreed to overwrite an existing item.
 * Only replace an existing item if `overwrite` is true, since there may be items on disk that the user was not asked about.
 */
export async function requestConfirmationForOverwritingItemIfNeeded(
    { itemProvider }: Pick<ExplorerCommandContext, "itemProvider">,
    sourcePath: string,
    newPath: string,
    targetCollection?: TypedCollection,
    // confirmation should not be required in most cases, e.g. when moving a request within the same folder (e.g. to update the sequence).
    confirmOnOverwritingSourceItem = false,
) {
    // Outside of collections, there are no registered items.
    const targetExists = targetCollection
        ? itemProvider.getRegisteredItem(targetCollection, newPath) != undefined
        : await checkIfPathExistsAsync(newPath);
    const needsConfirmation =
        targetExists &&
        (confirmOnOverwritingSourceItem
            ? true
            : normalizePath(newPath) != normalizePath(sourcePath));

    if (!needsConfirmation) {
        return { proceed: true, overwrite: false };
    }

    const pickedOption = await vscode.window.showInformationMessage(
        `An item with the path '${newPath}' already exists. Do you want to overwrite it?`,
        { modal: true },
        DialogOptionLabelEnum.Confirm,
    );

    const isConfirmed = pickedOption == DialogOptionLabelEnum.Confirm;

    return { proceed: isConfirmed, overwrite: isConfirmed };
}

export function openFile(path: string, viewColumn?: vscode.ViewColumn) {
    return vscode.commands.executeCommand(
        "vscode.open",
        vscode.Uri.file(path),
        viewColumn,
    );
}
