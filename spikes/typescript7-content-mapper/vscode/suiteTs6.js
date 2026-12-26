// Runs within the extension host for assumption 6: records what VS Code with its TS 6 server shows.
"use strict";

const fs = require("fs");
const path = require("path");
const vscode = require("vscode");
const { positionOf, canaryMessage } = require("../harness/scenarios");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run() {
    const root = vscode.workspace.workspaceFolders[0].uri.fsPath;
    const uri = (file) => vscode.Uri.file(path.join(root, file));
    const open = async (file) => {
        const document = await vscode.workspace.openTextDocument(uri(file));
        await vscode.window.showTextDocument(document, { preview: false });

        return document;
    };
    const diagnosticsOf = (file) =>
        vscode.languages
            .getDiagnostics(uri(file))
            .map(({ severity, source, code, message }) => ({
                severity: vscode.DiagnosticSeverity[severity],
                source,
                code: code?.value ?? code,
                message,
            }));
    const waitForCanary = async (file) => {
        const deadline = Date.now() + 60_000;
        while (
            !diagnosticsOf(file).some((d) => d.message === canaryMessage) &&
            Date.now() < deadline
        ) {
            await sleep(500);
        }
    };

    await open("file.js");
    await waitForCanary("file.js");

    let hover = "";
    if (process.env.SPIKE_PLUGIN === "true") {
        const document = await open("main.bru");
        await waitForCanary("main.bru");
        const { line, character } = positionOf(
            document.getText(),
            "getStatus",
            1,
        );
        const hovers = await vscode.commands.executeCommand(
            "vscode.executeHoverProvider",
            document.uri,
            new vscode.Position(line, character),
        );
        hover = hovers
            .flatMap((h) => h.contents)
            .map((c) => c.value ?? c)
            .join("\n");
    }

    await open("tsconfig.json");
    await sleep(8_000);

    fs.writeFileSync(
        process.env.SPIKE_RESULT,
        JSON.stringify({
            environment: {
                vscode: vscode.version,
                typescript7Extension: vscode.extensions.getExtension(
                    "TypeScriptTeam.native-preview",
                )
                    ? "installed"
                    : "not installed",
            },
            observed: {
                diagnostics: Object.fromEntries(
                    ["tsconfig.json", "file.js", "main.bru"].map((file) => [
                        file,
                        diagnosticsOf(file),
                    ]),
                ),
                hover,
                log: readServerLog(process.env.SPIKE_USER_DATA, root),
            },
        }),
    );
}

/** The version, the mentions of content mappers and the files of the configured project. */
function readServerLog(userData, root) {
    const logs = fs
        .readdirSync(userData, { recursive: true })
        .filter((file) => path.basename(file) === "tsserver.log")
        .map((file) => fs.readFileSync(path.join(userData, file), "utf8"));
    const lines = logs.join("\n").split("\n");
    const unique = (pattern) => [
        ...new Set(
            lines
                .filter((line) => pattern.test(line))
                .map((line) =>
                    line
                        .replaceAll(root, "<ws>")
                        .replace(/^.*?\] /, "")
                        .trim()
                        .slice(0, 300),
                ),
        ),
    ];

    return {
        version: unique(/\bVersion: \d+\.\d+/).slice(0, 2),
        contentMappers: unique(/contentMappers/i).slice(0, 8),
        collectionFiles: unique(/^\s+<?.*\.bru\b/).slice(0, 4),
    };
}

module.exports = { run };
