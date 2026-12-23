import * as assert from "node:assert";
import {
    Position,
    TestItem,
    TestItemCollection,
    Uri,
    window,
    WorkspaceEdit,
    workspace,
} from "vscode";
import {
    createTemporaryFolder,
    deleteTemporaryFolders,
    FixtureCollection,
    getExtensionApi,
    waitFor,
} from "./utils";

suite("Test controls in the editor", () => {
    teardown(deleteTemporaryFolders);

    for (const { collection, fileName, content } of [
        {
            collection: FixtureCollection.Bru,
            fileName: "request.bru",
            content: `meta {
  name: request
  type: http
  seq: 1
}
`,
        },
        {
            collection: FixtureCollection.Yaml,
            fileName: "request.yml",
            content: `info:
    name: request
    type: http
    seq: 1
`,
        },
    ]) {
        test(`are placed in an open request file of the ${collection} and follow unsaved edits`, async () => {
            const { testController } = await getExtensionApi();
            const folder = await createTemporaryFolder(collection, {
                [fileName]: content,
            });
            const uri = Uri.joinPath(folder, fileName);
            const getStartLine = () =>
                findTestItem(testController.items, uri)?.range?.start.line;

            await window.showTextDocument(uri);
            await waitFor(
                "The test item has a range.",
                () => getStartLine() == 0,
            );

            const edit = new WorkspaceEdit();
            edit.insert(uri, new Position(0, 0), "\n\n");
            assert.ok(await workspace.applyEdit(edit));

            await waitFor("The range has moved.", () => getStartLine() == 2);
        });
    }
});

function findTestItem(
    items: TestItemCollection,
    uri: Uri,
): TestItem | undefined {
    for (const [, item] of items) {
        const found =
            item.uri?.toString() == uri.toString()
                ? item
                : findTestItem(item.children, uri);

        if (found) {
            return found;
        }
    }
}
