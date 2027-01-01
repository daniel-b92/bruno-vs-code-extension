import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { TabInputText, Uri, window } from "vscode";
import { BrunoTreeItem } from "@shared";
import { closeTabsRelatedToItem } from "./closeTabsRelatedToItem";

describe("closeTabsRelatedToItem", () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("matches the drive letter of a file without ignoring case in the file name", async () => {
        const request = textTab("c:\\api\\a.bru");
        const close = mockTabs(
            request,
            textTab("d:\\api\\a.bru"),
            textTab("c:\\api\\A.bru"),
        );

        await closeTabsRelatedToItem(
            new BrunoTreeItem("C:\\api\\a.bru", true, false),
        );

        expect(close.mock.calls[0][0]).toEqual([request]);
    });

    it("matches descendants across drive letter case but not sibling folders with the same prefix", async () => {
        const request = textTab("c:\\api\\users\\a.bru");
        const close = mockTabs(
            request,
            textTab("c:\\api2\\a.bru"),
            textTab("d:\\api\\a.bru"),
        );

        await closeTabsRelatedToItem(
            new BrunoTreeItem("C:\\api", false, false),
        );

        expect(close.mock.calls[0][0]).toEqual([request]);
    });
});

function textTab(path: string) {
    return { input: new TabInputText(Uri.file(path)) };
}

function mockTabs(...tabs: ReturnType<typeof textTab>[]) {
    jest.replaceProperty(window.tabGroups, "all", [{ tabs }] as never);
    return jest.spyOn(window.tabGroups, "close");
}
