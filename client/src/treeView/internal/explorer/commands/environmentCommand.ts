import * as vscode from "vscode";
import { getConfiguredEnvironmentName } from "@global_shared";
import { ExplorerCommandContext } from "./interfaces";
import { showDialogForSettingEnvironment } from "../showDialogForSettingEnvironment";

export function registerEnvironmentCommands({
    treeViewId,
    itemProvider,
}: ExplorerCommandContext): vscode.Disposable[] {
    return [
        vscode.commands.registerCommand(
            `${treeViewId}.selectEnvironmentForCollection`,
            async (itemPath: string) => {
                const collection =
                    itemProvider.getAncestorCollectionForPath(itemPath);

                if (!collection) {
                    vscode.window.showErrorMessage(
                        "Could not find collection for selected item.",
                    );
                    return;
                }

                const wasUpdated = await showDialogForSettingEnvironment(
                    collection,
                    getConfiguredEnvironmentName(
                        collection.getRootDirectory(),
                        (sectionKey) =>
                            vscode.workspace.getConfiguration().get(sectionKey),
                    ),
                );

                if (wasUpdated) {
                    vscode.window.withProgress(
                        { location: { viewId: treeViewId } },
                        () => {
                            // Since a change of the selected environment is not reflected directly in the file system,
                            // we need to trigger a reload for the explorer to show the current data.
                            return itemProvider.reloadCollectionRootFolderItem(
                                itemPath,
                            );
                        },
                    );
                }
            },
        ),
    ];
}
