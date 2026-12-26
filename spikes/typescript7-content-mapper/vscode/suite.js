// Runs within the extension host: implements the driver of the scenarios with the VS Code API.
"use strict";

const fs = require("fs");
const path = require("path");
const vscode = require("vscode");
const { scenarios } = require("../harness/scenarios");
const { scenarios: projectScenarios } = require("../harness/projectScenarios");
const { scenarios: yamlScenarios } = require("./yamlScenarios");
const { runScenario } = require("../harness/runScenario");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run() {
    const extension = vscode.extensions.getExtension(
        "spike.bruno-mapper-spike",
    );
    const api = await extension.activate();
    const { typescript7Version, serverVersion } = api;
    const version = await serverVersion;

    const root = vscode.workspace.workspaceFolders[0].uri.fsPath;
    const result = await runScenario(
        [...scenarios, ...projectScenarios, ...yamlScenarios].find(
            (s) => s.id === process.env.SPIKE_SCENARIO,
        ),
        { root, path: (relativePath) => path.join(root, relativePath) },
        { ...createVsCodeDriver(), vscode, extension: api },
        process.env.SPIKE_MAPPER_LOG,
    );

    fs.writeFileSync(
        process.env.SPIKE_RESULT,
        JSON.stringify({
            environment: {
                vscode: vscode.version,
                typescript7Extension: typescript7Version,
                typescript: version,
            },
            result,
        }),
    );
}

function createVsCodeDriver() {
    const show = async (file) => {
        const document = await vscode.workspace.openTextDocument(file);
        await vscode.window.showTextDocument(document, { preview: false });

        return document;
    };

    const getErrors = (file) =>
        vscode.languages
            .getDiagnostics(vscode.Uri.file(file))
            .filter((d) => d.severity === vscode.DiagnosticSeverity.Error)
            .map(({ range, code, message }) => ({
                line: range.start.line,
                code: code?.value ?? code,
                message,
            }));

    const execute = async (command, file, { line, character }) => {
        await show(file);

        return vscode.commands.executeCommand(
            command,
            vscode.Uri.file(file),
            new vscode.Position(line, character),
        );
    };

    return {
        /** Checking every file is slow, since diagnostics are only pulled for visible files. */
        sampleSize: 5,
        timeout: 30_000,
        open: show,

        async close(file, { waitForRelease = true } = {}) {
            const document = await show(file);
            await vscode.commands.executeCommand(
                "workbench.action.closeActiveEditor",
            );

            if (!waitForRelease) {
                return;
            }

            // VS Code releases documents only some minutes after their editor was closed.
            const deadline = Date.now() + 300_000;
            while (!document.isClosed && Date.now() < deadline) {
                await sleep(1_000);
            }
            if (!document.isClosed) {
                throw new Error(`${file} was not closed by VS Code`);
            }
            await sleep(3_000);
        },

        /** Waits until the diagnostics do not change anymore. */
        async diagnostics(file) {
            await show(file);
            let previous;

            for (let i = 0; i < 20; i++) {
                await sleep(750);
                const current = JSON.stringify(getErrors(file));
                if (current === previous) {
                    break;
                }
                previous = current;
            }

            return getErrors(file);
        },

        /** The quick fixes for the errors of the file, like `lspClient.js`. */
        async codeActions(file) {
            await show(file);
            const uri = vscode.Uri.file(file);
            const actions = [];

            for (const diagnostic of vscode.languages.getDiagnostics(uri)) {
                const result = await vscode.commands.executeCommand(
                    "vscode.executeCodeActionProvider",
                    uri,
                    diagnostic.range,
                    vscode.CodeActionKind.QuickFix.value,
                );

                for (const { title, edit } of result) {
                    if (edit) {
                        actions.push({
                            title,
                            code: diagnostic.code?.value ?? diagnostic.code,
                            line: diagnostic.range.start.line,
                            edits: toEditsPerFile(edit),
                        });
                    }
                }
            }

            return actions;
        },

        /** Like `lspClient.js`. VS Code cancels the request, if e.g. the editor changes in the meantime. */
        async sourceActions(file, kind) {
            const document = await show(file);
            const request = () =>
                vscode.commands.executeCommand(
                    "vscode.executeCodeActionProvider",
                    document.uri,
                    new vscode.Range(0, 0, 0, 0),
                    kind,
                );
            let result;

            for (let attempt = 1; !result; attempt++) {
                await sleep(1_000);
                try {
                    result = await request();
                } catch (e) {
                    if (attempt === 5 || !String(e).includes("Canceled")) {
                        throw e;
                    }
                }
            }

            return result
                .filter(({ edit }) => edit)
                .map(({ title, edit }) => ({
                    title,
                    edits: toEditsPerFile(edit),
                }));
        },

        /** Applies the edits like VS Code does and returns the new content of the document. */
        async applyEdits(file, edits) {
            const document = await show(file);
            const workspaceEdit = new vscode.WorkspaceEdit();

            for (const { range, newText } of edits) {
                workspaceEdit.replace(
                    document.uri,
                    new vscode.Range(
                        range.start.line,
                        range.start.character,
                        range.end.line,
                        range.end.character,
                    ),
                    newText,
                );
            }

            await vscode.workspace.applyEdit(workspaceEdit);
            // Otherwise, the diagnostics of the old content could be considered stable.
            await sleep(3_000);

            return document.getText();
        },

        async hover(file, position) {
            const hovers = await execute(
                "vscode.executeHoverProvider",
                file,
                position,
            );

            return hovers
                .flatMap((hover) => hover.contents)
                .map((content) => content.value ?? content)
                .join("\n");
        },

        async definitions(file, position) {
            const locations = await execute(
                "vscode.executeDefinitionProvider",
                file,
                position,
            );

            return locations.map(
                (location) => (location.targetUri ?? location.uri).fsPath,
            );
        },
    };
}

function toEditsPerFile(workspaceEdit) {
    const position = ({ line, character }) => ({ line, character });

    return Object.fromEntries(
        workspaceEdit.entries().map(([uri, edits]) => [
            uri.fsPath,
            edits.map(({ range, newText }) => ({
                range: {
                    start: position(range.start),
                    end: position(range.end),
                },
                newText,
            })),
        ]),
    );
}

module.exports = { run };
