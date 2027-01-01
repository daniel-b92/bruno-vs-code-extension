import { Tab, window, TabInputText } from "vscode";
import { isPathEqualOrDescendant, isSameFilePath } from "@global_shared";
import { BrunoTreeItem } from "@shared";

export async function closeTabsRelatedToItem(item: BrunoTreeItem) {
    const path = item.getPath();
    const toClose: Tab[] = [];

    for (const group of window.tabGroups.all) {
        toClose.push(
            ...group.tabs.filter(
                (tab) =>
                    tab.input instanceof TabInputText &&
                    (item.isFile
                        ? isSameFilePath(tab.input.uri.fsPath, path)
                        : isPathEqualOrDescendant(tab.input.uri.fsPath, path)),
            ),
        );
    }

    await window.tabGroups.close(toClose);
}
