import type { TestController, TreeDataProvider, TreeItem } from "vscode";
import type { LanguageClient } from "vscode-languageclient/node";

/**
 * Returned by `activate`, but only if the extension runs in `ExtensionMode.Test`.
 * VS Code has no public API for reading the items of another extension's tree view or test controller.
 */
export interface ExtensionTestApi {
    treeDataProvider: TreeDataProvider<TreeItem>;
    testController: TestController;
    onDidChangeLanguageClientState: LanguageClient["onDidChangeState"];
}
