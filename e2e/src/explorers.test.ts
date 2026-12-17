import * as assert from "node:assert";
import { commands, TestItem, TreeDataProvider, TreeItem } from "vscode";
import {
    createTemporaryFolder,
    deleteTemporaryFolders,
    FixtureCollection,
    getExtensionApi,
    getRelativePath,
    waitFor,
} from "./utils";

suite("Collection explorer", () => {
    teardown(deleteTemporaryFolders);

    test("shows the folders and request files of both collections", async () => {
        const { treeDataProvider } = await getExtensionApi();
        // Fails if the view is not contributed in the `package.json`.
        await commands.executeCommand("brunoCollectionsView.focus");
        const expected = await createRequestFilesInBothCollections();

        await waitForTreeItems(treeDataProvider, expected);
    });

    test("can be refreshed without a restart of the language server and keeps working after a restart", async () => {
        const { treeDataProvider, onDidChangeLanguageClientState } =
            await getExtensionApi();
        await commands.executeCommand("brunoCollectionsView.focus");
        const shownBefore = await createRequestFilesInBothCollections();
        await waitForTreeItems(treeDataProvider, shownBefore);
        let stateChanges = 0;
        const subscription = onDidChangeLanguageClientState(
            () => stateChanges++,
        );

        try {
            await commands.executeCommand("brunoCollectionsView.refresh");
            await waitForTreeItems(treeDataProvider, shownBefore);
            assert.strictEqual(
                stateChanges,
                0,
                "The language server was restarted by the refresh.",
            );

            await commands.executeCommand("bruAsCode.restartLanguageServer");
            // Stopped, starting and running.
            await waitFor(
                "The language server has been restarted.",
                () => stateChanges >= 3,
            );
            // Only the restarted server can report these.
            const addedAfterwards = await createRequestFilesInBothCollections();
            await waitForTreeItems(treeDataProvider, addedAfterwards);
        } finally {
            subscription.dispose();
        }
    });
});

suite("Test explorer", () => {
    teardown(deleteTemporaryFolders);

    test("lists the request files of both collections", async () => {
        const { testController } = await getExtensionApi();
        const { resolveHandler } = testController;
        assert.ok(resolveHandler, "No resolve handler is registered.");
        await resolveHandler(undefined);
        const expected = await createRequestFilesInBothCollections();

        let items: string[] = [];
        await waitFor("The test explorer lists the new items.", () => {
            const rootItems: TestItem[] = [];
            testController.items.forEach((item) => rootItems.push(item));
            items = getItemsWithin(getTestItemPaths(rootItems), expected);
            return items.length >= expected.length;
        });

        assert.deepStrictEqual(items, expected);
    });
});

/**
 * Creates a folder with a request file in each fixture collection, after the collections have been loaded, so that
 * the explorers need to pick up the new files.
 * Returns the paths of the folders and files relative to the workspace, sorted alphabetically.
 */
async function createRequestFilesInBothCollections() {
    const bruFolder = await createTemporaryFolder(FixtureCollection.Bru, {
        "request.bru": `meta {
  name: request
  type: http
  seq: 1
}

get {
  url: https://example.com
  body: none
  auth: none
}
`,
    });
    const yamlFolder = await createTemporaryFolder(FixtureCollection.Yaml, {
        "request.yml": `info:
    name: request
    type: http
    seq: 1

http:
    method: GET
    url: https://example.com
`,
    });

    return [
        getRelativePath(bruFolder),
        `${getRelativePath(bruFolder)}/request.bru`,
        getRelativePath(yamlFolder),
        `${getRelativePath(yamlFolder)}/request.yml`,
    ].sort();
}

/** Waits until the tree shows exactly the expected items within their folders. */
async function waitForTreeItems(
    provider: TreeDataProvider<TreeItem>,
    expected: string[],
) {
    let items: string[] = [];
    await waitFor(`The tree view shows ${expected.join(", ")}.`, async () => {
        items = getItemsWithin(await getTreeItemPaths(provider), expected);
        return items.length >= expected.length;
    });

    assert.deepStrictEqual(items, expected);
}

/** Returns the paths that are one of the expected folders or files, or are located within one of the folders. */
function getItemsWithin(paths: string[], expected: string[]) {
    return paths.filter((path) =>
        expected.some((other) => path == other || path.startsWith(`${other}/`)),
    );
}

/** Returns the paths of all items in the tree relative to the workspace, sorted alphabetically. */
async function getTreeItemPaths(
    provider: TreeDataProvider<TreeItem>,
    parent?: TreeItem,
): Promise<string[]> {
    const children = (await provider.getChildren(parent)) ?? [];

    const paths = await Promise.all(
        children.map(async (child) => [
            getRelativePath(child.resourceUri),
            ...(await getTreeItemPaths(provider, child)),
        ]),
    );

    return paths.flat().sort();
}

/** Returns the paths of the items and their descendants relative to the workspace, sorted alphabetically. */
function getTestItemPaths(items: TestItem[]): string[] {
    return items
        .flatMap((item) => {
            const children: TestItem[] = [];
            item.children.forEach((child) => children.push(child));

            return [getRelativePath(item.uri), ...getTestItemPaths(children)];
        })
        .sort();
}
