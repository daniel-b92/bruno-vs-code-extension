import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { readdir, readFile, stat } from "fs/promises";
import { join } from "path";
import { window } from "vscode";
import {
    BrunoRequestFile,
    CollectionDirectory,
    CollectionFormat,
} from "@global_shared";
import {
    requestContent,
    useTemporaryDirectories,
    waitUntil,
} from "@global_shared/_testingUtils";
import {
    mockInputBox,
    mockVsCodeSettings,
    setupExplorerCommands,
} from "../../../../_testingUtils";
import { getMessageForNameUsedBySibling } from "../validateEnteredName";
import { registerCreatingCommands } from "./creatingCommands";

describe("creating commands", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("asks for the name of a new request file in the selected folder", async () => {
        const { runCommand, getTreeItem } = await setup();
        const showInputBox = jest.spyOn(window, "showInputBox");

        await runCommand("createRequestFile", getTreeItem("users"));
        // The command does not wait for the creation of the file.
        await waitUntil(() => showInputBox.mock.calls.length > 0);

        expect(showInputBox).toHaveBeenCalledWith(
            expect.objectContaining({
                title: "Create request file in 'users'",
            }),
        );
    });

    it("creates an empty file with the entered name and opens it", async () => {
        const { directory, runCommand, getTreeItem, executeCommand } =
            await setup();
        mockInputBox("notes.txt");

        await runCommand("createEmptyFile", getTreeItem("users"));

        const filePath = join(directory, "users", "notes.txt");
        expect(await readFile(filePath, "utf-8")).toBe("");
        expect(executeCommand).toHaveBeenCalledWith(
            "vscode.open",
            expect.objectContaining({ fsPath: filePath }),
            undefined,
        );
    });

    it("creates a folder with the entered name", async () => {
        const { directory, runCommand, getTreeItem } = await setup();
        mockInputBox("admins");

        await runCommand("createFolder", getTreeItem("users"));

        expect(
            (await stat(join(directory, "users", "admins"))).isDirectory(),
        ).toBe(true);
    });

    it.each([
        {
            commandName: "createEmptyFile",
            enteredName: "request.bru",
            expectedMessage: getMessageForNameUsedBySibling("request.bru"),
        },
        {
            commandName: "createEmptyFile",
            enteredName: "nested/notes.txt",
            expectedMessage: "The name must not contain '/' or '\\'",
        },
        {
            commandName: "createFolder",
            enteredName: "nested\\admins",
            expectedMessage: "The name must not contain '/' or '\\'",
        },
    ])(
        "$commandName rejects the name '$enteredName'",
        async ({ commandName, enteredName, expectedMessage }) => {
            const { directory, runCommand, getTreeItem } = await setup();
            const { validationMessages } = mockInputBox(enteredName);

            await runCommand(commandName, getTreeItem("users"));

            expect(validationMessages).toEqual([expectedMessage]);
            expect(await readdir(join(directory, "users"))).toEqual([
                "00010_request.bru",
            ]);
        },
    );

    /** Sets up the commands for a collection with a request in the folder `users`, with names prefixed with sequences. */
    async function setup() {
        const directory = await createTemporaryDirectory({
            "users/00010_request.bru": requestContent(
                CollectionFormat.Bru,
                "request",
                10,
            ),
        });
        mockVsCodeSettings({ "bru-as-code.prefixNamesWithSequence": true });

        return {
            directory,
            ...setupExplorerCommands(registerCreatingCommands, directory, [
                new CollectionDirectory(join(directory, "users")),
                new BrunoRequestFile(
                    join(directory, "users", "00010_request.bru"),
                    10,
                ),
            ]),
        };
    }
});
