// Runs within the extension host, see `runYamlReal.js`.
"use strict";

const fs = require("fs");
const path = require("path");
const vscode = require("vscode");
const { positionOf } = require("../harness/scenarios");
const { requestYaml, places, observeAll } = require("./yamlScenarios");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run() {
    const root = vscode.workspace.workspaceFolders[0].uri.fsPath;
    const t = { path: (relativePath) => path.join(root, relativePath) };
    const isTs7 = process.env.SPIKE_SERVER === "ts7";
    const activate = (id) => vscode.extensions.getExtension(id).activate();
    const { publisher, name } = require("../../../package.json");

    if (process.env.SPIKE_STAND_INS === "true") {
        (await activate("spike.bruno-stand-ins")).registerStandInProviders();
    }
    await activate(`${publisher}.${name}`);
    const mapper = isTs7
        ? await activate("spike.bruno-mapper-spike")
        : undefined;

    const request = await vscode.workspace.openTextDocument(
        t.path("collection/request.yml"),
    );
    await vscode.window.showTextDocument(request);
    if (mapper) {
        await mapper.serverVersion;
        mapper.register([".yml"]);
    }

    const { line, character } = positionOf(requestYaml, "alpha.toFixed", 1);
    const deadline = Date.now() + 60_000;
    let hover = "";
    while (!hover.includes("const alpha") && Date.now() < deadline) {
        await sleep(1_000);
        const hovers = await vscode.commands.executeCommand(
            "vscode.executeHoverProvider",
            request.uri,
            new vscode.Position(line, character),
        );
        hover = hovers
            .flatMap((h) => h.contents)
            .map((c) => c.value ?? c)
            .join("\n");
    }

    const observe = async () => {
        const observations = await observeAll(t, vscode);

        for (const [place, file] of places) {
            observations[place].formatOnSaveByTheExtension =
                await isReformattedOnSave(t.path(file));
        }

        return observations;
    };
    const observations = await observe();
    let withMiddleware;
    if (mapper) {
        mapper.registerEmptyAsNullMiddleware(
            [
                "textDocument/documentHighlight",
                "custom/textDocument/multiDocumentHighlight",
            ],
            () => {},
        );
        withMiddleware = await observe();
    }

    fs.writeFileSync(
        process.env.SPIKE_RESULT,
        JSON.stringify({
            environment: { vscode: vscode.version },
            observed: {
                handled: hover.includes("const alpha: 1"),
                observations,
                withMiddleware,
            },
        }),
    );
}

/** Whether "Format on Save" removes superfluous spaces in the Yaml, which the formatter of the extension does. */
async function isReformattedOnSave(file) {
    const document = await vscode.workspace.openTextDocument(file);
    await vscode.window.showTextDocument(document);
    const original = document.getText();
    const setting = vscode.workspace.getConfiguration("editor", {
        languageId: "yaml",
    });
    const setFormatOnSave = (value) =>
        setting.update(
            "formatOnSave",
            value,
            vscode.ConfigurationTarget.Global,
            true,
        );
    const replaceAll = async (text) => {
        const edit = new vscode.WorkspaceEdit();
        edit.replace(
            document.uri,
            new vscode.Range(
                new vscode.Position(0, 0),
                document.positionAt(document.getText().length),
            ),
            text,
        );
        await vscode.workspace.applyEdit(edit);
        await document.save();
    };

    await setFormatOnSave(true);
    await replaceAll(original.replace("name: ", "name:    "));
    await sleep(4_000);
    const reformatted = !document.getText().includes("name:    ");
    await vscode.commands.executeCommand("workbench.action.closeQuickOpen");
    await vscode.commands.executeCommand("notifications.clearAll");
    await setFormatOnSave(undefined);
    await replaceAll(original);

    return reformatted;
}

module.exports = { run };
