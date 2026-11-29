import {
    commands,
    CompletionList,
    Diagnostic,
    languages,
    Position,
    Uri,
    window,
    workspace,
} from "vscode";
import { getExtensionApi, getFixtureUri, waitFor } from "./utils";

suite("Language server", () => {
    suiteSetup(async () => {
        await getExtensionApi();
    });

    test("provides diagnostics for an invalid Bru file", async () => {
        await expectDiagnostic(
            "bruCollection/folder/invalid.bru",
            // The code for blocks with unknown names.
            ({ code }) => code == "bru10",
        );
    });

    test("provides diagnostics for an invalid Yaml file", async () => {
        await expectDiagnostic(
            "yamlCollection/folder/invalid.yml",
            ({ source, message }) =>
                source == "Bruno" &&
                message.startsWith("Unknown key 'unknownKey'"),
        );
    });

    test("provides completions for a Bru file", async () => {
        await expectCompletion(
            "bruCollection/folder/valid.bru",
            // The empty line after the last block.
            new Position(11, 0),
            "script:pre-request",
        );
    });

    test("provides completions for a Yaml file", async () => {
        await expectCompletion(
            "yamlCollection/folder/valid.yml",
            // The empty line after the last section.
            new Position(8, 0),
            "runtime",
        );
    });
});

async function openFixtureFile(relativePath: string) {
    const uri = getFixtureUri(relativePath);
    // The document needs to be visible, since the diagnostics are only pulled for visible documents.
    await window.showTextDocument(await workspace.openTextDocument(uri));

    return uri;
}

async function expectDiagnostic(
    relativePath: string,
    isExpected: (diagnostic: Diagnostic) => boolean,
) {
    const uri = await openFixtureFile(relativePath);

    await waitFor(() => languages.getDiagnostics(uri).some(isExpected));
}

async function expectCompletion(
    relativePath: string,
    position: Position,
    expectedLabel: string,
) {
    const uri = await openFixtureFile(relativePath);

    // The server registers its completion provider asynchronously.
    await waitFor(async () =>
        (await getCompletionLabels(uri, position)).includes(expectedLabel),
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
