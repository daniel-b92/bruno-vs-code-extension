import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { join } from "path";
import { Uri, ViewColumn } from "vscode";
import { BrunoRequestFile } from "@global_shared";
import { absolutePath } from "@global_shared/_testingUtils";
import { setupExplorerCommands } from "../../../../_testingUtils";
import { registerGeneralCommands } from "./generalCommands";

describe("general commands", () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("refreshes the explorer", async () => {
        const { context, runCommand } = setup();
        const refresh = jest.fn(() => Promise.resolve());
        Object.assign(context.treeDataProvider, { refresh });

        await runCommand("refresh");

        expect(refresh).toHaveBeenCalledTimes(1);
    });

    it("opens a file in a new tab group", async () => {
        const { path, runCommand, getTreeItem, executeCommand } = setup();

        await runCommand("openInNewTabgroup", getTreeItem("request.bru"));

        expect(executeCommand).toHaveBeenCalledWith(
            "vscode.open",
            Uri.file(path),
            ViewColumn.Beside,
        );
    });
});

/** Sets up the commands for a collection with one request. */
function setup() {
    const directory = absolutePath("collection");
    const path = join(directory, "request.bru");

    return {
        path,
        ...setupExplorerCommands(registerGeneralCommands, directory, [
            new BrunoRequestFile(path, 1),
        ]),
    };
}
