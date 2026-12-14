import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { join } from "path";
import { commands, window } from "vscode";
import {
    BrunoRequestFile,
    CollectionDirectory,
    CollectionFormat,
    CollectionItem,
} from "@global_shared";
import {
    requestContent,
    useTemporaryDirectories,
} from "@global_shared/_testingUtils";
import { BrunoTreeItem } from "@shared";
import {
    createExplorerCommandContext,
    mockVsCodeSettings,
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
                const runCommand = setupCommands(directory, [
                    new CollectionDirectory(join(directory, "users")),
                    new BrunoRequestFile(
                        join(directory, "users", "request.bru"),
                        3,
                    ),
                ]);

                await runCommand("normalizeSequences", "users");

                expect(showInformationMessage).toHaveBeenCalledTimes(messages);
            },
        );
    });
});

/**
 * Registers the sequence commands for a Bru collection with the given items.
 * Returns a function for running a command on an item (the path is relative to the directory).
 */
function setupCommands(directory: string, items: CollectionItem[]) {
    const registerCommand = jest.spyOn(commands, "registerCommand");
    const { context, getTreeItem } = createExplorerCommandContext(
        directory,
        items,
    );
    registerSequenceCommands(context);

    return async (commandName: string, itemPath: string) => {
        const [, command] =
            registerCommand.mock.calls.find(([id]) =>
                id.endsWith(`.${commandName}`),
            ) ?? [];
        await (command as (item: BrunoTreeItem) => Promise<void>)(
            getTreeItem(itemPath),
        );
    };
}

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
