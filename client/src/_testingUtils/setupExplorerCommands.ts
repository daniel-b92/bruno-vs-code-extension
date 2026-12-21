import { jest } from "@jest/globals";
import { commands } from "vscode";
import { CollectionFormat, CollectionItem } from "@global_shared";
import { ExplorerCommandContext } from "../treeView/internal/explorer/commands/interfaces";
import { createExplorerCommandContext } from "./createExplorerCommandContext";

/**
 * Registers commands of the collection explorer for a Bru collection with the given items (see `createExplorerCommandContext`).
 * `runCommand` runs a registered command, either by its full ID or by the part after the ID of the tree view.
 * `executeCommand` tracks the VS Code commands that are executed by it.
 * Tests that use this need to call `jest.restoreAllMocks()` afterwards.
 */
export function setupExplorerCommands(
    register: (context: ExplorerCommandContext) => unknown,
    directory: string,
    items: CollectionItem[],
    format = CollectionFormat.Bru,
) {
    const registerCommand = jest.spyOn(commands, "registerCommand");
    const executeCommand = jest.spyOn(commands, "executeCommand");
    const { context, getTreeItem } = createExplorerCommandContext(
        directory,
        CollectionFormat.Bru,
        items,
        format,
    );
    register(context);

    const runCommand = async (commandName: string, ...args: unknown[]) => {
        const [, command] =
            registerCommand.mock.calls.find(
                ([id]) =>
                    id == commandName ||
                    id == `${context.treeViewId}.${commandName}`,
            ) ?? [];

        if (!command) {
            throw new Error(`Command '${commandName}' is not registered.`);
        }

        await (command as (...args: unknown[]) => unknown)(...args);
    };

    return { context, getTreeItem, runCommand, executeCommand };
}
