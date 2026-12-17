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

    it("saves the picked environment and updates the collection root element", async () => {
        const {
            directory,
            runCommand,
            updateSettings,
            getRootElement,
            changes,
        } = setup();
        const rootElement = getRootElement();
        jest.spyOn(window, "showQuickPick").mockResolvedValue({
            label: "dev",
        } as never);

        await runCommand("selectEnvironmentForCollection", directory);

        expect(updateSettings).toHaveBeenCalledWith(
            getEnvironmentSettingsKey(),
            { [directory]: "dev" },
            true,
        );
        expect(changes).toEqual([rootElement]);
        expect(getRootElement()).toBe(rootElement);
        expect(rootElement.description).toBe("Selected environment: 'dev'");
    });

    it("does nothing if the selection is cancelled", async () => {
        const { directory, runCommand, updateSettings, changes } = setup();

        await runCommand("selectEnvironmentForCollection", directory);

        expect(updateSettings).not.toHaveBeenCalled();
        expect(changes).toEqual([]);
    });
});

/** Sets up the command for an empty collection. */
function setup() {
    const directory = absolutePath("collection");
    const settings: Record<string, unknown> = {};
    const updateSettings = jest.fn((...args: unknown[]) => {
        const [key, value] = args as [string, unknown];
        settings[key] = value;
        return Promise.resolve();
    });
    mockVsCodeSettings(settings, updateSettings);

    const { context, runCommand, getTreeItem } = setupExplorerCommands(
        registerEnvironmentCommands,
        directory,
        [],
    );
    const changes: unknown[] = [];
    context.treeDataProvider.onDidChangeTreeData((item) => changes.push(item));

    return {
        directory,
        runCommand,
        updateSettings,
        getRootElement: () => getTreeItem(""),
        changes,
    };
}
