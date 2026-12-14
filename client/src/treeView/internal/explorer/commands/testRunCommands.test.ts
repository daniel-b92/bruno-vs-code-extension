import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { join } from "path";
import { EventEmitter, Uri } from "vscode";
import { BrunoRequestFile } from "@global_shared";
import { absolutePath } from "@global_shared/_testingUtils";
import { setupExplorerCommands } from "../../../../_testingUtils";
import { registerTestRunCommands } from "./testRunCommands";

describe("test run commands", () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it.each([
        { commandName: "startTestRun", withDialog: false },
        { commandName: "openDialogForTestRun", withDialog: true },
    ])(
        "$commandName requests a test run for the item",
        async ({ commandName, withDialog }) => {
            const directory = absolutePath("collection");
            const path = join(directory, "request.bru");
            const emitter = new EventEmitter<{
                uri: Uri;
                withDialog: boolean;
            }>();
            const fire = jest.spyOn(emitter, "fire");
            const { runCommand, getTreeItem } = setupExplorerCommands(
                (context) => registerTestRunCommands(context, emitter),
                directory,
                [new BrunoRequestFile(path, 1)],
            );

            await runCommand(commandName, getTreeItem("request.bru"));

            expect(fire.mock.calls).toEqual([
                [{ uri: Uri.file(path), withDialog }],
            ]);
        },
    );
});
