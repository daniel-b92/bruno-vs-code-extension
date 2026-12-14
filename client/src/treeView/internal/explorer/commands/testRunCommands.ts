import * as vscode from "vscode";
import { BrunoTreeItem } from "@shared";
import { ExplorerCommandContext } from "./interfaces";

export function registerTestRunCommands(
    { treeViewId }: ExplorerCommandContext,
    startTestRunEmitter: vscode.EventEmitter<{
        uri: vscode.Uri;
        withDialog: boolean;
    }>,
): vscode.Disposable[] {
    return [
        vscode.commands.registerCommand(
            `${treeViewId}.startTestRun`,
            (item: BrunoTreeItem) => {
                startTestRunEmitter.fire({
                    uri: vscode.Uri.file(item.getPath()),
                    withDialog: false,
                });
            },
        ),
        vscode.commands.registerCommand(
            `${treeViewId}.openDialogForTestRun`,
            (item: BrunoTreeItem) => {
                startTestRunEmitter.fire({
                    uri: vscode.Uri.file(item.getPath()),
                    withDialog: true,
                });
            },
        ),
    ];
}
