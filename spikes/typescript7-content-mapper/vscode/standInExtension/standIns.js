"use strict";

/** Stand-ins for the features of another Yaml extension, e.g. Prettier or the Yaml extension of Red Hat. */
/** @param vscode the API of the calling extension, to which VS Code attributes the providers */
function registerStandInProviders(vscode) {
    const yaml = { language: "yaml" };
    const firstLine = new vscode.Range(0, 0, 0, 1);

    return [
        vscode.languages.registerDocumentFormattingEditProvider(yaml, {
            provideDocumentFormattingEdits: () => [
                vscode.TextEdit.insert(
                    new vscode.Position(0, 0),
                    "# formatted by stand-in\n",
                ),
            ],
        }),
        vscode.languages.registerDocumentSymbolProvider(yaml, {
            provideDocumentSymbols: () => [
                new vscode.DocumentSymbol(
                    "stand-in symbol",
                    "",
                    vscode.SymbolKind.Key,
                    firstLine,
                    firstLine,
                ),
            ],
        }),
        vscode.languages.registerDocumentHighlightProvider(yaml, {
            provideDocumentHighlights: () => [
                new vscode.DocumentHighlight(
                    firstLine,
                    vscode.DocumentHighlightKind.Write,
                ),
            ],
        }),
    ];
}

module.exports = { registerStandInProviders };
