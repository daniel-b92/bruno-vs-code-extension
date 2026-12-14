import * as vscode from "vscode";
import { basename, resolve } from "path";
import { promisify } from "util";
import { mkdir, writeFile } from "fs";
import { BrunoTreeItem } from "@shared";
import { ExplorerCommandContext } from "./interfaces";
import {
    getSiblingNamesForValidatingNewName,
    openFile,
} from "../explorerActionHelpers";
import {
    validateNameHasNoPathSeparator,
    validateNameIsNotUsedBySibling,
} from "../validateEnteredName";
import { validateNewItemNameIsUnique } from "../validateNewItemNameIsUnique";
import { createRequestFile } from "../fileUtils/createRequestFile";

export function registerCreatingCommands(
    context: ExplorerCommandContext,
): vscode.Disposable[] {
    const { treeViewId, itemProvider, cacheSyncingHelper } = context;

    return [
        vscode.commands.registerCommand(
            `${treeViewId}.createRequestFile`,
            (item: BrunoTreeItem) => {
                createRequestFile(itemProvider, cacheSyncingHelper, item);
            },
        ),
        vscode.commands.registerCommand(
            `${treeViewId}.createEmptyFile`,
            async (item: BrunoTreeItem) => {
                const parentFolderPath = item.getPath();
                const siblingNamesWithoutPrefix =
                    await getSiblingNamesForValidatingNewName(
                        context,
                        parentFolderPath,
                        { isFile: true },
                    );

                const fileName = await vscode.window.showInputBox({
                    title: `Create file in '${basename(parentFolderPath)}'`,
                    validateInput: async (newFileName: string) =>
                        validateNameHasNoPathSeparator(newFileName) ??
                        (await validateNewItemNameIsUnique(
                            resolve(parentFolderPath, newFileName),
                        )) ??
                        validateNameIsNotUsedBySibling(
                            newFileName,
                            siblingNamesWithoutPrefix,
                        ),
                });

                if (fileName == undefined) {
                    return;
                }

                const filePath = resolve(parentFolderPath, fileName);
                await writeFileAndOpenItOnSuccess(filePath, "");
            },
        ),
        vscode.commands.registerCommand(
            `${treeViewId}.createFolder`,
            async (item: BrunoTreeItem) => {
                const parentFolderPath = item.getPath();
                const siblingNamesWithoutPrefix =
                    await getSiblingNamesForValidatingNewName(
                        context,
                        parentFolderPath,
                        { isFile: false },
                    );

                const folderName = await vscode.window.showInputBox({
                    title: `Create folder in '${basename(parentFolderPath)}'`,
                    validateInput: async (newFolderName: string) =>
                        validateNameHasNoPathSeparator(newFolderName) ??
                        (await validateNewItemNameIsUnique(
                            resolve(parentFolderPath, newFolderName),
                        )) ??
                        validateNameIsNotUsedBySibling(
                            newFolderName,
                            siblingNamesWithoutPrefix,
                        ),
                });

                if (folderName == undefined) {
                    return;
                }

                await promisify(mkdir)(
                    resolve(parentFolderPath, folderName),
                ).catch(() => {
                    vscode.window.showErrorMessage(
                        `An unexpected error occured.`,
                    );
                });
            },
        ),
    ];
}

async function writeFileAndOpenItOnSuccess(filePath: string, content: string) {
    const failed = await promisify(writeFile)(filePath, content).catch(() => {
        vscode.window.showErrorMessage(`An unexpected error occured.`);
        return true;
    });

    if (!failed) {
        await openFile(filePath);
    }

    return !failed;
}
