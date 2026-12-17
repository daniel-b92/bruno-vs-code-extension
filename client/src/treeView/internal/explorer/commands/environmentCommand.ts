import * as vscode from "vscode";
import { getConfiguredEnvironmentName } from "@global_shared";
import { ExplorerCommandContext } from "./interfaces";
import { showDialogForSettingEnvironment } from "../showDialogForSettingEnvironment";

export function registerEnvironmentCommands({
    treeViewId,
    itemProvider,
    treeDataProvider,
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
                    // The cache does not report this change, since it is not reflected in the file system.
                    treeDataProvider.updateCollectionRootElement(itemPath);
                }
            },
        ),
    ];
}
