import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { mkdir, readdir, readFile } from "fs/promises";
import { join } from "path";
import { window } from "vscode";
import {
    BrunoRequestFile,
    CollectionDirectory,
    CollectionFormat,
} from "@global_shared";
import {
    requestContent,
    runRequestBlock,
    useTemporaryDirectories,
} from "@global_shared/_testingUtils";
import { DialogOptionLabelEnum } from "@shared";
import {
    mockVsCodeSettings,
    setupExplorerCommands,
} from "../../../../_testingUtils";
import { registerCopyPasteCommands } from "./copyPasteCommands";

describe("copy and paste commands", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("enables pasting after copying and disables it after pasting", async () => {
        const { directory, runCommand, getTreeItem, executeCommand } =
            await setup();

        await runCommand("copyFile", getTreeItem(sourcePath));
        expect(getPasteEnablement(executeCommand)).toEqual([true]);

        await runCommand("pasteFile", getTreeItem("empty"));
        expect(getPasteEnablement(executeCommand)).toEqual([true, false]);
        expect(await readdir(join(directory, "empty"))).toEqual([
            "request.bru",
        ]);

        // There is nothing left to paste.
        await runCommand("pasteFile", getTreeItem("other"));
        expect(await readdir(join(directory, "other"))).toEqual([
            "request.bru",
        ]);
        expect(await readOtherRequest(directory)).toContain("name: other\n");
    });

    it("does not paste anything without copying first", async () => {
        const { directory, runCommand, getTreeItem } = await setup();

        await runCommand("pasteFile", getTreeItem("empty"));

        expect(await readdir(join(directory, "empty"))).toEqual([]);
    });

    it.each([
        {
            description: "overwrites an existing file after confirmation",
            pickedOption: DialogOptionLabelEnum.Confirm,
            expectedContent: 'runRequest("copied")',
            expectedEnablement: [true, false],
        },
        {
            description: "keeps an existing file without confirmation",
            pickedOption: undefined,
            expectedContent: "name: other\n",
            expectedEnablement: [true],
        },
    ])(
        "$description",
        async ({ pickedOption, expectedContent, expectedEnablement }) => {
            const { directory, runCommand, getTreeItem, executeCommand } =
                await setup();
            const showInformationMessage = jest
                .spyOn(window, "showInformationMessage")
                .mockResolvedValue(pickedOption as never);

            await runCommand("copyFile", getTreeItem(sourcePath));
            await runCommand("pasteFile", getTreeItem("other"));

            expect(showInformationMessage.mock.calls).toEqual([
                [
                    expect.stringContaining("Do you want to overwrite it?"),
                    { modal: true },
                    DialogOptionLabelEnum.Confirm,
                ],
            ]);
            expect(await readOtherRequest(directory)).toContain(
                expectedContent,
            );
            expect(getPasteEnablement(executeCommand)).toEqual(
                expectedEnablement,
            );
        },
    );

    /** Sets up the commands for a collection with two requests of the same file name and an empty folder. */
    async function setup() {
        const directory = await createTemporaryDirectory({
            [sourcePath]: requestContent(
                CollectionFormat.Bru,
                "request",
                1,
                runRequestBlock("copied"),
            ),
            "other/request.bru": requestContent(
                CollectionFormat.Bru,
                "other",
                1,
            ),
        });
        await mkdir(join(directory, "empty"));
        mockVsCodeSettings({});

        return {
            directory,
            ...setupExplorerCommands(registerCopyPasteCommands, directory, [
                new CollectionDirectory(join(directory, "source")),
                new CollectionDirectory(join(directory, "other")),
                new CollectionDirectory(join(directory, "empty")),
                new BrunoRequestFile(join(directory, sourcePath), 1),
                new BrunoRequestFile(
                    join(directory, "other", "request.bru"),
                    1,
                ),
            ]),
        };
    }
});

const sourcePath = join("source", "request.bru");

function readOtherRequest(directory: string) {
    return readFile(join(directory, "other", "request.bru"), "utf-8");
}

/** The values that the context key for enabling the paste command has been set to. */
function getPasteEnablement(executeCommand: { mock: { calls: unknown[][] } }) {
    return executeCommand.mock.calls
        .filter(
            ([command, key]) =>
                command == "setContext" && key == "BruAsCode.canPasteFile",
        )
        .map(([, , enabled]) => enabled);
}
