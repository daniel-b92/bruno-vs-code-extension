import * as vscode from "vscode";
import { isSameFilePath } from "@global_shared";
import {
    TypedCollectionItemProvider,
    OutputChannelLogger,
    BrunoTreeItem,
} from "@shared";
import { BrunoTreeItemProvider } from "./brunoTreeItemProvider";
import { ContextRootItemProvider } from "./contextRoots/contextRootItemProvider";
import { CollectionDragAndDropController } from "./explorer/collectionDragAndDropController";
import { registerCopyPasteCommands } from "./explorer/commands/copyPasteCommands";
import { registerCreatingCommands } from "./explorer/commands/creatingCommands";
import { registerDeletingCommands } from "./explorer/commands/deletingCommand";
import { registerDuplicatingCommands } from "./explorer/commands/duplicatingCommands";
import { registerEnvironmentCommands } from "./explorer/commands/environmentCommand";
import { registerGeneralCommands } from "./explorer/commands/generalCommands";
import { ExplorerCommandContext } from "./explorer/commands/interfaces";
import { registerRenamingCommands } from "./explorer/commands/renamingCommand";
import { registerSequenceCommands } from "./explorer/commands/sequenceCommands";
import { registerTestRunCommands } from "./explorer/commands/testRunCommands";
import { tryToRevealItem } from "./explorer/revealItem";

export class CollectionExplorer {
    constructor(
        itemProvider: TypedCollectionItemProvider,
        startTestRunEmitter: vscode.EventEmitter<{
            uri: vscode.Uri;
            withDialog: boolean;
        }>,
        logger?: OutputChannelLogger,
    ) {
        if (
            !vscode.workspace.workspaceFolders ||
            vscode.workspace.workspaceFolders.length == 0
        ) {
            throw new Error(
                "Activation of collection explorer failed because no workspace folders were found!",
            );
        }
        const treeViewId = "brunoCollectionsView";
        const workspaceRoot = vscode.workspace.workspaceFolders[0].uri.fsPath;
        const contextRootProvider = new ContextRootItemProvider(
            itemProvider,
            workspaceRoot,
            logger,
        );
        this.disposables.push(contextRootProvider);

        const treeDataProvider = new BrunoTreeItemProvider(
            workspaceRoot,
            itemProvider,
            contextRootProvider,
            logger,
        );
        this.treeDataProvider = treeDataProvider;

        const context: ExplorerCommandContext = {
            treeViewId,
            itemProvider,
            contextRootProvider,
            treeDataProvider,
            logger,
        };

        const treeView = vscode.window.createTreeView(treeViewId, {
            treeDataProvider,
            dragAndDropController: new CollectionDragAndDropController(context),
            showCollapseAll: true,
        });

        this.disposables.push(
            ...registerGeneralCommands(context),
            ...registerCreatingCommands(context),
            ...registerRenamingCommands(context),
            ...registerDuplicatingCommands(context),
            ...registerDeletingCommands(context),
            ...registerTestRunCommands(context, startTestRunEmitter),
            ...registerEnvironmentCommands(context),
            ...registerSequenceCommands(context),
            ...registerCopyPasteCommands(context),
            ...registerRevealListeners(context, treeView),
        );
    }

    public readonly treeDataProvider: BrunoTreeItemProvider;
    private disposables: vscode.Disposable[] = [];

    public dispose() {
        for (const disposable of this.disposables) {
            disposable.dispose();
        }
    }
}

/** Reveals the file of the active editor in the collection explorer. */
function registerRevealListeners(
    context: ExplorerCommandContext,
    treeView: vscode.TreeView<BrunoTreeItem>,
): vscode.Disposable[] {
    return [
        vscode.window.onDidChangeActiveTextEditor(async (e) => {
            if (treeView.visible && e) {
                await tryToRevealItem(context, e.document.fileName, treeView);
            }
        }),
        treeView.onDidChangeVisibility(async (e) => {
            if (e.visible && vscode.window.activeTextEditor) {
                await tryToRevealItem(
                    context,
                    vscode.window.activeTextEditor.document.fileName,
                    treeView,
                );
            }
        }),
        vscode.window.onDidChangeTextEditorSelection(async (e) => {
            if (
                treeView.visible &&
                treeView.selection.every(
                    (treeItem) =>
                        !isSameFilePath(
                            treeItem.getPath(),
                            e.textEditor.document.fileName,
                        ),
                )
            )
                await tryToRevealItem(
                    context,
                    e.textEditor.document.fileName,
                    treeView,
                );
        }),
    ];
}
