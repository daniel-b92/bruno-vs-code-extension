import * as assert from "node:assert";
import { extensions, Uri, workspace } from "vscode";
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

export function getFixtureUri(relativePath: string) {
    const [workspaceFolder] = workspace.workspaceFolders ?? [];
    assert.ok(workspaceFolder, "No workspace folder is open.");

    return Uri.joinPath(workspaceFolder.uri, relativePath);
}

/** The folders and request files of both fixture collections, as shown by the collection and test explorer. */
export const expectedFoldersAndRequests = [
    "bruCollection",
    "bruCollection/folder",
    "bruCollection/folder/invalid.bru",
    "bruCollection/folder/valid.bru",
    "yamlCollection",
    "yamlCollection/folder",
    "yamlCollection/folder/invalid.yml",
    "yamlCollection/folder/valid.yml",
];
