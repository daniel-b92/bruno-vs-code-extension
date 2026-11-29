import * as assert from "node:assert";
import { commands, TestItem, TreeDataProvider, TreeItem, Uri } from "vscode";
import {
    expectedFoldersAndRequests,
    getExtensionApi,
    getFixtureUri,
    waitFor,
} from "./utils";

suite("Collection explorer", () => {
    test("shows the collections with their folders and request files", async () => {
        const { treeDataProvider } = await getExtensionApi();
        // Fails if the view is not contributed in the `package.json`.
        await commands.executeCommand("brunoCollectionsView.focus");

        let items: string[] = [];
        await waitFor(async () => {
            items = await getTreeItemPaths(treeDataProvider);
            return expectedFoldersAndRequests.every((path) =>
                items.includes(path),
            );
        });

        assert.deepStrictEqual(
            // The collection root files are shown as well.
            items.filter(
                (path) =>
                    !path.endsWith("/bruno.json") &&
                    !path.endsWith("/opencollection.yml"),
            ),
            expectedFoldersAndRequests,
        );
    });
});

suite("Test explorer", () => {
    test("lists the request files of both collections", async () => {
        const { testController } = await getExtensionApi();
        const { resolveHandler } = testController;
        assert.ok(resolveHandler, "No resolve handler is registered.");

        await resolveHandler(undefined);

        const getPaths = () => {
            const items: TestItem[] = [];
            testController.items.forEach((item) => items.push(item));
            return getTestItemPaths(items);
        };
        await waitFor(
            () => getPaths().length >= expectedFoldersAndRequests.length,
        );

        assert.deepStrictEqual(getPaths(), expectedFoldersAndRequests);
    });
});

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

function getRelativePath(uri: Uri | undefined) {
    assert.ok(uri, "Item has no URI.");

    // The URIs of collection roots have a trailing slash.
    return uri.path.slice(getFixtureUri("").path.length + 1).replace(/\/$/, "");
}
