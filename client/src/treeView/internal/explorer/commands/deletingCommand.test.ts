import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { readdir } from "fs/promises";
import { join } from "path";
import { window } from "vscode";
import {
    BrunoRequestFile,
    CollectionDirectory,
    CollectionFormat,
} from "@global_shared";
import {
    getRequestSequences,
    requestContent,
    useTemporaryDirectories,
} from "@global_shared/_testingUtils";
import { DialogOptionLabelEnum } from "@shared";
import {
    mockVsCodeSettings,
    setupExplorerCommands,
} from "../../../../_testingUtils";
import { registerDeletingCommands } from "./deletingCommand";

describe("deleteItem command", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("keeps the item without confirmation", async () => {
        const { directory, runCommand, getTreeItem } = await setup(undefined);

        await runCommand("deleteItem", getTreeItem(join("users", "a.bru")));

        expect((await readdir(join(directory, "users"))).sort()).toEqual([
            "a.bru",
            "b.bru",
        ]);
    });

    it("deletes a file after confirmation and renumbers its siblings", async () => {
        const { directory, runCommand, getTreeItem } = await setup(
            DialogOptionLabelEnum.Confirm,
        );

        await runCommand("deleteItem", getTreeItem(join("users", "a.bru")));

        expect(await getRequestSequences(join(directory, "users"))).toEqual({
            "b.bru": 1,
        });
    });

    it("deletes a folder with its content after confirmation", async () => {
        const { directory, runCommand, getTreeItem } = await setup(
            DialogOptionLabelEnum.Confirm,
        );

        await runCommand("deleteItem", getTreeItem("users"));

        expect(await readdir(directory)).toEqual([]);
    });

    /**
     * Sets up the command for a collection with two requests in the folder `users`, with automatic renumbering of sequences.
     * The confirmation dialog returns the given option.
     */
    async function setup(pickedOption: DialogOptionLabelEnum | undefined) {
        const directory = await createTemporaryDirectory({
            "users/a.bru": requestContent(CollectionFormat.Bru, "a", 1),
            "users/b.bru": requestContent(CollectionFormat.Bru, "b", 2),
        });
        mockVsCodeSettings({
            "bru-as-code.renumberSequencesAutomatically": true,
        });
        jest.spyOn(window, "showInformationMessage").mockResolvedValue(
            pickedOption as never,
        );

        return {
            directory,
            ...setupExplorerCommands(registerDeletingCommands, directory, [
                new CollectionDirectory(join(directory, "users")),
                new BrunoRequestFile(join(directory, "users", "a.bru"), 1),
                new BrunoRequestFile(join(directory, "users", "b.bru"), 2),
            ]),
        };
    }
});
