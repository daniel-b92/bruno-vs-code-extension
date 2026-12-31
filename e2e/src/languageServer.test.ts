import {
    commands,
    CompletionList,
    Diagnostic,
    languages,
    Position,
    TextEdit,
    Uri,
    window,
    workspace,
} from "vscode";
import {
    createTemporaryFolder,
    deleteTemporaryFolders,
    FixtureCollection,
    waitFor,
} from "./utils";

suite("Language server", () => {
    teardown(deleteTemporaryFolders);

    test("provides diagnostics for an invalid Bru file", async () => {
        const uri = await openNewFile(
            FixtureCollection.Bru,
            "request.bru",
            `meta {
  name: request
  type: http
  seq: 1
}

get {
  url: https://example.com
  body: none
  auth: none
}

unknown-block {
  key: value
}
`,
        );

        // The code for blocks with unknown names.
        await waitFor("Diagnostic `bru10` for the Bru file.", () =>
            languages.getDiagnostics(uri).some(({ code }) => code == "bru10"),
        );
    });

    test("provides diagnostics for an invalid Yaml file", async () => {
        const uri = await openNewFile(
            FixtureCollection.Yaml,
            "request.yml",
            `info:
    name: request
    type: http
    seq: 1

http:
    method: GET
    url: https://example.com

unknownKey: value
`,
        );

        await waitFor("Diagnostic for the unknown key in the Yaml file.", () =>
            languages.getDiagnostics(uri).some(isUnknownKeyDiagnostic),
        );
    });

    test("provides completions for a Bru file", async () => {
        const uri = await openNewFile(
            FixtureCollection.Bru,
            "request.bru",
            `meta {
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
        );

        await expectCompletionAtEnd(uri, "script:pre-request");
    });

    test("provides completions for a Yaml file", async () => {
        const uri = await openNewFile(
            FixtureCollection.Yaml,
            "request.yml",
            `info:
    name: request
    type: http
    seq: 1

http:
    method: GET
    url: https://example.com
`,
        );

        await expectCompletionAtEnd(uri, "runtime");
    });

    test("formats the scripts of a Bru file", async () => {
        const uri = await openNewFile(
            FixtureCollection.Bru,
            "request.bru",
            `meta {
  name: request
  type: http
  seq: 1
}

get {
  url: https://example.com
  body: none
  auth: none
}

script:pre-request {
const value=1;console.log( value )
}
`,
        );

        await expectFormattedTextWith(
            uri,
            "  const value = 1;\n  console.log(value);\n",
        );
    });

    test("formats the scripts of a Yaml file", async () => {
        const uri = await openNewFile(
            FixtureCollection.Yaml,
            "request.yml",
            `info:
  name: request
  type: http
  seq: 1

http:
  method: GET
  url: https://example.com

runtime:
  scripts:
    - type: before-request
      code: |-
        const value=1;console.log( value )
`,
        );

        await expectFormattedTextWith(
            uri,
            "        const value = 1;\n        console.log(value);\n",
        );
    });
});

/** Creates the file in a new folder of the collection and shows it in an editor. */
async function openNewFile(
    collection: FixtureCollection,
    fileName: string,
    content: string,
) {
    const folder = await createTemporaryFolder(collection, {
        [fileName]: content,
    });
    const uri = Uri.joinPath(folder, fileName);
    // The document needs to be visible, since the diagnostics are only pulled for visible documents.
    await window.showTextDocument(await workspace.openTextDocument(uri));

    return uri;
}

function isUnknownKeyDiagnostic({ source, message }: Diagnostic) {
    return source == "Bruno" && message.startsWith("Unknown key 'unknownKey'");
}

/** Expects a completion with the given label at the end of the document, i.e. on the empty line after the last block. */
async function expectCompletionAtEnd(uri: Uri, expectedLabel: string) {
    const document = await workspace.openTextDocument(uri);
    const position = document.positionAt(document.getText().length);

    // The server registers its completion provider asynchronously.
    await waitFor(`Completion '${expectedLabel}' for ${uri.path}.`, async () =>
        (await getCompletionLabels(uri, position)).includes(expectedLabel),
    );
}

/** Expects that the document contains the given text after formatting it. The document itself is not changed. */
async function expectFormattedTextWith(uri: Uri, expectedText: string) {
    // The server registers its formatting provider asynchronously.
    await waitFor(`Formatted text for ${uri.path}.`, async () =>
        (await getFormattedText(uri)).includes(expectedText),
    );
}

async function getFormattedText(uri: Uri) {
    const document = await workspace.openTextDocument(uri);
    const edits = await commands.executeCommand<TextEdit[] | undefined>(
        "vscode.executeFormatDocumentProvider",
        uri,
        { tabSize: 2, insertSpaces: true },
    );

    // VS Code splits the edits of the server into minimal ones. They are applied from the end, so that the offsets stay valid.
    return [...(edits ?? [])]
        .sort((a, b) => b.range.start.compareTo(a.range.start))
        .reduce(
            (text, { range, newText }) =>
                text.slice(0, document.offsetAt(range.start)) +
                newText +
                text.slice(document.offsetAt(range.end)),
            document.getText(),
        );
}

async function getCompletionLabels(uri: Uri, position: Position) {
    const { items } = await commands.executeCommand<CompletionList>(
        "vscode.executeCompletionItemProvider",
        uri,
        position,
    );

    return items.map(({ label }) =>
        typeof label == "string" ? label : label.label,
    );
}
