import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { readdir, readFile } from "fs/promises";
import { join } from "path";
import { BrunoRequestFile, CollectionFormat } from "@global_shared";
import {
    createFolderItem,
    folderSettingsContent,
    requestContent,
    useTemporaryDirectories,
} from "@global_shared/_testingUtils";
import {
    mockVsCodeSettings,
    setupExplorerCommands,
} from "../../../../_testingUtils";
import { registerDuplicatingCommands } from "./duplicatingCommands";

describe("duplicating commands", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("duplicates a file with the next free name", async () => {
        const directory = await createTemporaryDirectory({
            "request.bru": requestContent(CollectionFormat.Bru, "request", 1),
            "request_Copy.bru": requestContent(CollectionFormat.Bru, "copy", 2),
        });
        mockVsCodeSettings({});
        const { runCommand, getTreeItem } = setupExplorerCommands(
            registerDuplicatingCommands,
            directory,
            [
                new BrunoRequestFile(join(directory, "request.bru"), 1),
                new BrunoRequestFile(join(directory, "request_Copy.bru"), 2),
            ],
        );

        await runCommand("duplicateFile", getTreeItem("request.bru"));

        expect((await readdir(directory)).sort()).toEqual([
            "request.bru",
            "request_Copy.bru",
            "request_Copy1.bru",
        ]);
        expect(
            await readFile(join(directory, "request_Copy1.bru"), "utf-8"),
        ).toContain("name: request_Copy1\n");
    });

    it("duplicates a folder and updates the copied settings file", async () => {
        const directory = await createTemporaryDirectory({
            "users/folder.bru": folderSettingsContent(
                CollectionFormat.Bru,
                "users",
                1,
            ),
        });
        mockVsCodeSettings({});
        const { runCommand, getTreeItem } = setupExplorerCommands(
            registerDuplicatingCommands,
            directory,
            [
                createFolderItem(
                    join(directory, "users"),
                    CollectionFormat.Bru,
                    1,
                ),
            ],
        );

        await runCommand("duplicateFolder", getTreeItem("users"));

        expect((await readdir(directory)).sort()).toEqual([
            "users",
            "users_Copy",
        ]);
        expect(
            await readFile(
                join(directory, "users_Copy", "folder.bru"),
                "utf-8",
            ),
        ).toBe(folderSettingsContent(CollectionFormat.Bru, "users_Copy", 2));
    });
});
