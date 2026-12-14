import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { readdir } from "fs/promises";
import { join } from "path";
import { window, workspace } from "vscode";
import {
    BrunoRequestFile,
    CollectionDirectory,
    CollectionFormat,
    renameItemToMatchSequenceCommand,
} from "@global_shared";
import {
    requestContent,
    useTemporaryDirectories,
} from "@global_shared/_testingUtils";
import { DialogOptionLabelEnum } from "@shared";
import {
    applyWorkspaceEdit,
    mockVsCodeSettings,
    setupExplorerCommands,
} from "../../../../_testingUtils";
import { registerSequenceCommands } from "./sequenceCommands";

describe("sequence commands", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe("normalizeSequences command", () => {
        it.each([
            { description: "another step", pickedStep: 10, messages: 1 },
            { description: "the configured step", pickedStep: 1, messages: 0 },
            { description: "no step", pickedStep: undefined, messages: 0 },
        ])(
            "offers $messages time(s) to save the step after picking $description",
            async ({ pickedStep, messages }) => {
                const directory = await createTemporaryDirectory({
                    "users/request.bru": requestContent(
                        CollectionFormat.Bru,
                        "request",
                        3,
                    ),
                });
                mockVsCodeSettings({});
                mockStepSelection(pickedStep);
                const showInformationMessage = jest.spyOn(
                    window,
                    "showInformationMessage",
                );
                const { runCommand, getTreeItem } = setupExplorerCommands(
                    registerSequenceCommands,
                    directory,
                    [
                        new CollectionDirectory(join(directory, "users")),
                        new BrunoRequestFile(
                            join(directory, "users", "request.bru"),
                            3,
                        ),
                    ],
                );

                await runCommand("normalizeSequences", getTreeItem("users"));

                expect(showInformationMessage).toHaveBeenCalledTimes(messages);
            },
        );
    });

    describe("removeSequencePrefixes command", () => {
        it.each([
            {
                description: "removes the prefixes after confirmation",
                pickedOption: DialogOptionLabelEnum.Confirm,
                expectedFile: "request.bru",
            },
            {
                description: "keeps the prefixes without confirmation",
                pickedOption: undefined,
                expectedFile: "00010_request.bru",
            },
        ])("$description", async ({ pickedOption, expectedFile }) => {
            const directory = await createTemporaryDirectory({
                "users/00010_request.bru": requestContent(
                    CollectionFormat.Bru,
                    "request",
                    10,
                ),
            });
            mockVsCodeSettings({});
            jest.spyOn(workspace, "applyEdit").mockImplementation(
                applyWorkspaceEdit,
            );
            jest.spyOn(window, "showInformationMessage").mockResolvedValue(
                pickedOption as never,
            );
            const { runCommand, getTreeItem } = setupExplorerCommands(
                registerSequenceCommands,
                directory,
                [
                    new CollectionDirectory(join(directory, "users")),
                    new BrunoRequestFile(
                        join(directory, "users", "00010_request.bru"),
                        10,
                    ),
                ],
            );

            await runCommand("removeSequencePrefixes", getTreeItem("users"));

            expect(await readdir(join(directory, "users"))).toEqual([
                expectedFile,
            ]);
        });
    });

    describe("command for renaming an item to match its sequence", () => {
        it("renames the item", async () => {
            const directory = await createTemporaryDirectory({
                "request.bru": requestContent(
                    CollectionFormat.Bru,
                    "request",
                    10,
                ),
            });
            jest.spyOn(workspace, "applyEdit").mockImplementation(
                applyWorkspaceEdit,
            );
            const { runCommand } = setupExplorerCommands(
                registerSequenceCommands,
                directory,
                [],
            );

            await runCommand(
                renameItemToMatchSequenceCommand,
                join(directory, "request.bru"),
                join(directory, "00010_request.bru"),
                true,
            );

            expect(await readdir(directory)).toEqual(["00010_request.bru"]);
        });

        it("does not overwrite an existing item", async () => {
            const directory = await createTemporaryDirectory({
                "request.bru": requestContent(CollectionFormat.Bru, "a", 10),
                "00010_request.bru": requestContent(
                    CollectionFormat.Bru,
                    "b",
                    10,
                ),
            });
            const showWarningMessage = jest.spyOn(window, "showWarningMessage");
            const applyEdit = jest.spyOn(workspace, "applyEdit");
            const { runCommand } = setupExplorerCommands(
                registerSequenceCommands,
                directory,
                [],
            );

            await runCommand(
                renameItemToMatchSequenceCommand,
                join(directory, "request.bru"),
                join(directory, "00010_request.bru"),
                true,
            );

            expect(showWarningMessage).toHaveBeenCalledTimes(1);
            expect(applyEdit).not.toHaveBeenCalled();
        });
    });
});

/** Makes the quick pick for the sequence step return the given step, or be cancelled for `undefined`. */
function mockStepSelection(step: number | undefined) {
    let accept = () => {};
    let hide = () => {};
    jest.spyOn(window, "createQuickPick").mockReturnValue({
        onDidAccept: (listener: () => void) => (accept = listener),
        onDidHide: (listener: () => void) => (hide = listener),
        show() {
            if (step === undefined) {
                hide();
                return;
            }
            Object.assign(this, { activeItems: [{ value: step }] });
            accept();
        },
        hide: () => hide(),
        dispose: () => {},
    } as never);
}
