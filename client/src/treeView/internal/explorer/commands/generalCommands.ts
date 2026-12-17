import * as vscode from "vscode";
import { BrunoTreeItem } from "@shared";
import { ExplorerCommandContext } from "./interfaces";
import { openFile } from "../explorerActionHelpers";

export function registerGeneralCommands({
    treeViewId,
    treeDataProvider,
}: ExplorerCommandContext): vscode.Disposable[] {
    return [
        vscode.commands.registerCommand(`${treeViewId}.refresh`, () => {
            return vscode.window.withProgress(
                { location: { viewId: treeViewId } },
                () => {
                    return treeDataProvider.refresh();
                },
            );
        }),
        vscode.commands.registerCommand(
            `${treeViewId}.openInNewTabgroup`,
            (item: BrunoTreeItem) => {
                openFile(item.getPath(), vscode.ViewColumn.Beside);
            },
        ),
    ];
}
