import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { window } from "vscode";
import { getEnvironmentSettingsKey } from "@global_shared";
import { absolutePath } from "@global_shared/_testingUtils";
import {
    mockVsCodeSettings,
    setupExplorerCommands,
} from "../../../../_testingUtils";
import { registerEnvironmentCommands } from "./environmentCommand";

describe("selectEnvironmentForCollection command", () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("saves the picked environment and reloads the collection", async () => {
        const { directory, runCommand, updateSettings, reload } = setup();
        jest.spyOn(window, "showQuickPick").mockResolvedValue({
            label: "dev",
        } as never);

        await runCommand("selectEnvironmentForCollection", directory);

        expect(updateSettings).toHaveBeenCalledWith(
            getEnvironmentSettingsKey(),
            { [directory]: "dev" },
            true,
        );
        expect(reload).toHaveBeenCalledWith(directory);
    });

    it("does nothing if the selection is cancelled", async () => {
        const { directory, runCommand, updateSettings, reload } = setup();

        await runCommand("selectEnvironmentForCollection", directory);

        expect(updateSettings).not.toHaveBeenCalled();
        expect(reload).not.toHaveBeenCalled();
    });
});

/** Sets up the command for an empty collection. */
function setup() {
    const directory = absolutePath("collection");
    const updateSettings = jest.fn((..._args: unknown[]) => Promise.resolve());
    mockVsCodeSettings({}, updateSettings);
    const reload = jest.fn((..._args: unknown[]) => Promise.resolve());

    const { context, runCommand } = setupExplorerCommands(
        registerEnvironmentCommands,
        directory,
        [],
    );
    Object.assign(context.itemProvider, {
        reloadCollectionRootFolderItem: reload,
    });

    return { directory, runCommand, updateSettings, reload };
}
