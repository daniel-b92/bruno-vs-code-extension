import { describe, it, expect, jest, afterEach } from "@jest/globals";
import * as vscode from "vscode";
import { BrunoTreeItem } from "./brunoTreeItem";
import { mockVsCodeSettings } from "../../_testingUtils";

describe("BrunoTreeItem", () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("uses the given icon", () => {
        const icon = new vscode.ThemeIcon("arrow-swap");

        const item = new BrunoTreeItem(
            "/collection/request.bru",
            true,
            false,
            undefined,
            undefined,
            icon,
        );

        expect(item.iconPath).toBe(icon);
    });

    it.each([
        ["file", true, vscode.ThemeIcon.File],
        ["folder", false, vscode.ThemeIcon.Folder],
    ])(
        "uses the theme icon for a %s without a custom icon",
        (_, isFile, expectedIcon) => {
            const item = new BrunoTreeItem("/collection/item", isFile, false);

            expect(item.iconPath).toBe(expectedIcon);
        },
    );

    it("sets the resource URI, so that the icon theme can derive the icon from the file name", () => {
        const item = new BrunoTreeItem("/collection/script.js", true, false);

        expect((item.resourceUri as vscode.Uri).path).toBe(
            "/collection/script.js",
        );
    });

    it("shows the sequence 0 in the description and tooltip", () => {
        const item = new BrunoTreeItem("/collection/folder", false, false, 0);

        expect(item.description).toBe("seq: 0");
        expect((item.tooltip as vscode.MarkdownString).value).toBe(
            "folder (seq: 0)",
        );
    });

    it("lists the tags in the tooltip without commas", () => {
        const item = new BrunoTreeItem(
            "/collection/request.bru",
            true,
            false,
            1,
            ["a", "b"],
        );

        expect((item.tooltip as vscode.MarkdownString).value).toBe(
            "request\\.bru (seq: 1)\n\ntags: \n- a\n- b",
        );
    });

    it("escapes the file name and tags only in the Markdown tooltip", () => {
        const item = new BrunoTreeItem(
            "/collection/__init__.bru",
            true,
            false,
            1,
            ["*smoke*", "[api]"],
        );

        expect((item.tooltip as vscode.MarkdownString).value).toBe(
            "\\_\\_init\\_\\_\\.bru (seq: 1)\n\ntags: \n- \\*smoke\\*\n- \\[api\\]",
        );
        expect(item.label).toBe("__init__.bru");
        expect(item.description).toBe("seq: 1, tags: ('*smoke*','[api]')");
    });

    it("keeps the plain text tooltip for a file without a sequence", () => {
        const item = new BrunoTreeItem("/collection/__init__.bru", true, false);

        expect(item.tooltip).toBe("__init__.bru");
    });

    it("escapes the collection and environment names only in the tooltip", () => {
        mockVsCodeSettings({
            "bru-as-code.testRunEnvironments": { "/__api__": "[dev]" },
        });
        const item = new BrunoTreeItem("/__api__", false, true);

        expect((item.tooltip as vscode.MarkdownString).value).toBe(
            "Collection root '\\_\\_api\\_\\_'\n- Selected environment: '\\[dev\\]'",
        );
        expect(item.description).toBe("Selected environment: '[dev]'");
    });

    describe("label", () => {
        it.each([true, false])(
            "is the full file name, including the sequence prefix, if prefixing names with sequences is enabled: %s",
            (prefixNames) => {
                mockVsCodeSettings({
                    "bru-as-code.prefixNamesWithSequence": prefixNames,
                });

                const item = new BrunoTreeItem(
                    "/collection/00010_get-token.bru",
                    true,
                    false,
                    10,
                );

                expect(item.label).toBe("00010_get-token.bru");
                expect((item.tooltip as vscode.MarkdownString).value).toBe(
                    "00010\\_get\\-token\\.bru (seq: 10)",
                );
            },
        );
    });
});
