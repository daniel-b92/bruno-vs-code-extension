import * as assert from "node:assert";
import { randomUUID } from "node:crypto";
import { commands, extensions, Uri, workspace } from "vscode";
import type { ExtensionTestApi } from "../../client/src/testApi";
import { waitUntil } from "../../shared/_testingUtils/waitUntil";

/** Starting VS Code, the language server and loading the collections can take a while, e.g. on CI runners. */
const timeoutInMs = 30_000;

export function waitFor(condition: () => boolean | PromiseLike<boolean>) {
    return waitUntil(condition, timeoutInMs, 100);
}

/**
 * Intentionally does not activate the extension, so that the tests fail if VS Code does not do it on its own.
 */
export async function getExtensionApi() {
    const extension = extensions.getExtension<ExtensionTestApi>(
        "daniel-b92.bru-as-code",
    );
    assert.ok(extension, "Extension is not installed.");
    await waitFor(() => extension.isActive);

    return extension.exports;
}

/** The collections in the fixture workspace. They only contain their root files, tests add the files they need. */
export enum FixtureCollection {
    Bru = "bruCollection",
    Yaml = "yamlCollection",
}

export function getWorkspaceUri(relativePath: string) {
    const [workspaceFolder] = workspace.workspaceFolders ?? [];
    assert.ok(workspaceFolder, "No workspace folder is open.");

    return Uri.joinPath(workspaceFolder.uri, relativePath);
}

/** Returns the path of the URI relative to the workspace folder, without a trailing slash. */
export function getRelativePath(uri: Uri | undefined) {
    assert.ok(uri, "Item has no URI.");

    return uri.path
        .slice(getWorkspaceUri("").path.length + 1)
        .replace(/\/$/, "");
}

const temporaryFolders: Uri[] = [];

/**
 * Creates a folder with the given files (relative path → content) in a fixture collection and returns its URI.
 * Each call uses a new folder name, so that tests only see their own files. Call `deleteTemporaryFolders` in the
 * `teardown` of the suite to delete it again.
 */
export async function createTemporaryFolder(
    collection: FixtureCollection,
    files: Record<string, string>,
) {
    // Folders of aborted runs are not deleted, but ignored by git (see `.gitignore`).
    const folder = getWorkspaceUri(
        `${collection}/tmp-${randomUUID().slice(0, 8)}`,
    );
    temporaryFolders.push(folder);

    for (const [relativePath, content] of Object.entries(files)) {
        await workspace.fs.writeFile(
            Uri.joinPath(folder, relativePath),
            new TextEncoder().encode(content),
        );
    }

    return folder;
}

/** Closes all editors and deletes the folders created by `createTemporaryFolder`. */
export async function deleteTemporaryFolders() {
    await commands.executeCommand("workbench.action.closeAllEditors");

    for (const folder of temporaryFolders.splice(0)) {
        await workspace.fs.delete(folder, {
            recursive: true,
            useTrash: false,
        });
    }
}
