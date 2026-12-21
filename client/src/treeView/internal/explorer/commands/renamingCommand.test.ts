import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { readdir, readFile } from "fs/promises";
import { join } from "path";
import { workspace } from "vscode";
import {
    BrunoRequestFile,
    CollectionFormat,
    CollectionItem,
    getFileExtensionForFormat,
} from "@global_shared";
import {
    createFolderItem,
    folderSettingsContent,
    requestContent,
    useTemporaryDirectories,
} from "@global_shared/_testingUtils";
import {
    applyWorkspaceEdit,
    mockInputBox,
    mockVsCodeSettings,
    setupExplorerCommands,
} from "../../../../_testingUtils";
import { getMessageForNameUsedBySibling } from "../validateEnteredName";
import { registerRenamingCommands } from "./renamingCommand";

describe("renameItem command", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it.each([
        {
            description: "renames a file without adding a prefix",
            prefixNamesWithSequence: false,
            originalName: "old.bru",
            displayedName: "old.bru",
            enteredName: "new.bru",
        },
        {
            description: "keeps the sequence prefix of a file",
            prefixNamesWithSequence: true,
            originalName: "00010_old.bru",
            displayedName: "00010_old.bru",
            enteredName: "00010_new.bru",
        },
        {
            description: "adds a missing sequence prefix to a file",
            prefixNamesWithSequence: true,
            originalName: "old.bru",
            displayedName: "00010_old.bru",
            enteredName: "00010_new.bru",
        },
    ])(
        "$description",
        async ({
            prefixNamesWithSequence,
            originalName,
            displayedName,
            enteredName,
        }) => {
            const directory = await createTemporaryDirectory({
                [originalName]: requestContent(CollectionFormat.Bru, "old", 10),
            });
            const { showInputBox } = mockInputBox(enteredName);
            const { runCommand, getTreeItem } = setup(
                directory,
                [new BrunoRequestFile(join(directory, originalName), 10)],
                prefixNamesWithSequence,
            );

            await runCommand("renameItem", getTreeItem(originalName));

            expect(showInputBox).toHaveBeenCalledWith(
                expect.objectContaining({ value: displayedName }),
            );
            expect(await readdir(directory)).toEqual([enteredName]);
            expect(
                await readFile(join(directory, enteredName), "utf-8"),
            ).toContain("name: new\n");
        },
    );

    it.each([
        [CollectionFormat.Bru, "v1.brunch"],
        [CollectionFormat.Yaml, "v1.yml-backup"],
    ])(
        "removes only the final extension from the stored name when renaming a request (%s)",
        async (format, name) => {
            const extension = getFileExtensionForFormat(format);
            const originalName = `old${extension}`;
            const enteredName = `${name}${extension}`;
            const directory = await createTemporaryDirectory({
                [originalName]: requestContent(format, "old", 1),
            });
            mockInputBox(enteredName);
            const { context, runCommand, getTreeItem } = setup(directory, [
                new BrunoRequestFile(join(directory, originalName), 1),
            ]);
            const [collection] =
                context.itemProvider.getRegisteredCollections();
            jest.spyOn(collection, "getFormat").mockReturnValue(format);

            await runCommand("renameItem", getTreeItem(originalName));

            expect(await readdir(directory)).toEqual([enteredName]);
            expect(await readFile(join(directory, enteredName), "utf-8")).toBe(
                requestContent(format, name, 1),
            );
        },
    );

    it("renames a folder and updates the name in its settings file", async () => {
        const directory = await createTemporaryDirectory({
            "users/folder.bru": folderSettingsContent(
                CollectionFormat.Bru,
                "users",
                1,
            ),
        });
        mockInputBox("admins");
        const { runCommand, getTreeItem } = setup(directory, [
            createFolderItem(join(directory, "users"), CollectionFormat.Bru, 1),
        ]);

        await runCommand("renameItem", getTreeItem("users"));

        expect(await readdir(directory)).toEqual(["admins"]);
        expect(
            await readFile(join(directory, "admins", "folder.bru"), "utf-8"),
        ).toContain("name: admins\n");
    });

    it("rejects a name that only differs in the sequence prefix from the one of a sibling", async () => {
        const directory = await createTemporaryDirectory({
            "00010_first.bru": requestContent(CollectionFormat.Bru, "a", 10),
            "00020_second.bru": requestContent(CollectionFormat.Bru, "b", 20),
        });
        const { validationMessages } = mockInputBox("00020_first.bru");
        const applyEdit = jest.spyOn(workspace, "applyEdit");
        const { runCommand, getTreeItem } = setup(
            directory,
            [
                new BrunoRequestFile(join(directory, "00010_first.bru"), 10),
                new BrunoRequestFile(join(directory, "00020_second.bru"), 20),
            ],
            true,
        );

        await runCommand("renameItem", getTreeItem("00020_second.bru"));

        expect(validationMessages).toEqual([
            getMessageForNameUsedBySibling("first.bru"),
        ]);
        expect(applyEdit).not.toHaveBeenCalled();
    });
});

/** Sets up the command for a collection with the given items. Renames are applied to the file system. */
function setup(
    directory: string,
    items: CollectionItem[],
    prefixNamesWithSequence = false,
) {
    mockVsCodeSettings({
        "bru-as-code.prefixNamesWithSequence": prefixNamesWithSequence,
    });
    jest.spyOn(workspace, "applyEdit").mockImplementation(applyWorkspaceEdit);

    return setupExplorerCommands(registerRenamingCommands, directory, items);
}
