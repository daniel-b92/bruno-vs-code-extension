// Assumption 5: registering `.yml` doesn't break other Yaml features. Only for VS Code, since it is about the
// interaction of providers: the same files are observed before and after the registration.
"use strict";

const { positionOf } = require("../harness/scenarios");
const {
    visibleTexts,
    shownHighlights,
    quickPickPlaceholder,
} = require("./workbench");

/** Bits of the mappings, see the content mapper protocol. */
const FOLDING_RANGES = 16384;
const DOCUMENT_SYMBOLS = 262144;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A Yaml file outside of a collection, for which the mapper returns empty text. */
const plainYaml = [
    "server:",
    "  name: alpha",
    "  replicas: 2",
    "client:",
    "  name: alpha",
    "  retries: 3",
    "",
].join("\n");

const requestYaml = [
    "info:",
    "  name: alpha",
    "  type: http",
    "runtime:",
    "  scripts:",
    "    - type: tests",
    "      code: |-",
    "        const alpha = 1;",
    '        test("status", () => {',
    "          alpha.toFixed();",
    "        });",
    "",
].join("\n");

const files = {
    "plain/config.yml": plainYaml,
    "collection/opencollection.yml": `opencollection: "1.0.0"\ninfo:\n  name: spike\n`,
    "collection/request.yml": requestYaml,
};

/** Where the cursor is placed. */
const places = [
    ["plain Yaml", "plain/config.yml", plainYaml, "alpha"],
    ["request, Yaml part", "collection/request.yml", requestYaml, "alpha"],
    ["request, script", "collection/request.yml", requestYaml, "alpha.toFixed"],
];

async function observe(vscode, file, content, needle) {
    const document = await vscode.workspace.openTextDocument(file);
    const editor = await vscode.window.showTextDocument(document, {
        preview: false,
    });
    const run = (command, ...args) =>
        vscode.commands.executeCommand(command, ...args);
    const { line, character } = positionOf(content, needle, 1);
    const position = new vscode.Position(line, character);
    const resetCursor = () =>
        (editor.selection = new vscode.Selection(position, position));

    await run("workbench.action.focusActiveEditorGroup");
    await run("notifications.clearAll");
    // Moving to the empty last line first, so that the highlights are computed again.
    const end = document.positionAt(document.getText().length);
    editor.selection = new vscode.Selection(end, end);
    await sleep(1_500);
    // Twice, since VS Code sometimes keeps no highlights after coming from another file or position.
    let highlights;
    for (let i = 0; i < 2; i++) {
        editor.selection = new vscode.Selection(end, end);
        await sleep(1_000);
        resetCursor();
        // Only the highlights of visible lines are rendered and the window is small without a display.
        editor.revealRange(
            new vscode.Range(Math.max(0, line - 3), 0, line, 0),
            vscode.TextEditorRevealType.AtTop,
        );
        await run("editor.action.wordHighlight.trigger");
        await sleep(2_000);
        highlights = await shownHighlights();
    }

    const symbols = (
        (await run("vscode.executeDocumentSymbolProvider", document.uri)) ?? []
    ).map((s) => s.name);

    const visibleLinesWhenFolded = await foldAll(vscode, editor);

    resetCursor();
    const selections = [];
    for (let i = 0; i < 3; i++) {
        await run("editor.action.smartSelect.expand");
        await sleep(500);
        const { start, end } = editor.selection;
        selections.push(
            `${start.line}:${start.character}-${end.line}:${end.character}`,
        );
    }
    resetCursor();
    await run("editor.action.triggerSuggest");
    await sleep(2_000);
    const suggestions = await visibleTexts(".suggest-widget .monaco-list-row");
    await run("hideSuggestWidget");

    // Not awaited, since the command only returns after a prompt was answered.
    const textBefore = document.getText();
    run("editor.action.formatDocument").then(undefined, () => {});
    await sleep(3_000);
    const formatting = {
        quickPick: await quickPickPlaceholder(),
        prompt: await visibleTexts(
            ".quick-input-widget, .monaco-dialog-box, .notification-list-item-message",
        ),
        messageInEditor: await visibleTexts(".monaco-editor-overlaymessage"),
    };
    await run("workbench.action.closeQuickOpen");
    await run("notifications.clearAll");
    formatting.changedText = document.getText() !== textBefore;
    if (formatting.changedText) {
        await run("workbench.action.files.revert");
    }

    const formatOnSave = await observeFormatOnSave(vscode, editor);

    const diagnostics = vscode.languages
        .getDiagnostics(document.uri)
        .map(({ code, message }) => `${code?.value ?? code}: ${message}`);

    return {
        highlights,
        symbols,
        visibleLinesWhenFolded,
        selections,
        suggestions,
        formatting,
        formatOnSave,
        diagnostics,
    };
}

/** Folds everything and returns the lines that remain visible. */
async function foldAll(vscode, editor) {
    await vscode.commands.executeCommand("editor.unfoldAll");
    editor.selection = new vscode.Selection(0, 0, 0, 0);
    editor.revealRange(
        new vscode.Range(0, 0, 0, 0),
        vscode.TextEditorRevealType.AtTop,
    );
    // The folding ranges are only computed again after a change of the providers or of the document.
    await sleep(1_500);
    await vscode.commands.executeCommand("editor.foldAll");
    await sleep(1_500);
    const visibleLines = editor.visibleRanges.map(
        (r) => `${r.start.line}-${r.end.line}`,
    );
    await vscode.commands.executeCommand("editor.unfoldAll");

    return visibleLines;
}

/** Saves a change with "Format on Save" enabled and restores the file afterwards. */
async function observeFormatOnSave(vscode, editor) {
    const { document } = editor;
    const original = document.getText();
    const setFormatOnSave = (value) =>
        vscode.workspace
            .getConfiguration("editor", { languageId: "yaml" })
            .update(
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
    };

    await setFormatOnSave(true);
    await replaceAll(`${original}\n`);
    document.save().then(undefined, () => {});
    await sleep(3_000);
    // Also includes notifications that are not shown as a popup.
    await vscode.commands.executeCommand("notifications.showList");
    await sleep(1_000);
    const observed = {
        formatted: document.getText().startsWith("# formatted"),
        quickPick: await quickPickPlaceholder(),
        notifications: await visibleTexts(".notification-list-item-message"),
    };
    await vscode.commands.executeCommand("workbench.action.closeQuickOpen");
    await vscode.commands.executeCommand("notifications.clearAll");
    await setFormatOnSave(undefined);
    await replaceAll(original);
    await document.save();

    return observed;
}

async function observeAll(t, vscode) {
    const observations = {};

    for (const [place, file, content, needle] of places) {
        observations[place] = await observe(
            vscode,
            t.path(file),
            content,
            needle,
        );
    }

    return observations;
}

function yamlScenario({ id, title, standIns }) {
    return {
        id,
        assumption: 5,
        title,
        files,
        vscodeOnly: true,
        deferRegistration: true,
        async run(t, { vscode, extension }) {
            if (standIns) {
                extension.registerStandInProviders();
            }
            const before = await observeAll(t, vscode);

            const registration = extension.register([".yml"]);

            // The hover proves that the server handles the Yaml files now.
            const request = t.path("collection/request.yml");
            const deadline = Date.now() + 30_000;
            let hover = "";
            while (!hover.includes("const alpha") && Date.now() < deadline) {
                await sleep(1_000);
                hover = await t.hover(request, requestYaml, "alpha.toFixed");
            }
            t.check(
                "control",
                "after the registration, the script of the request is handled by Typescript",
                hover.includes("const alpha: 1"),
                hover,
            );
            const registered = await observeAll(t, vscode);

            const responses = [];
            const record = (method, uri, response) =>
                responses.push(
                    `${method} ${t.relative(uri)}: ${response?.length ?? response}`,
                );
            extension.registerEmptyAsNullMiddleware(
                [
                    "textDocument/documentHighlight",
                    "custom/textDocument/multiDocumentHighlight",
                ],
                record,
            );
            const withMiddleware = await observeAll(t, vscode);

            // Beyond the plan: the same for folding, and no folding ranges and symbols from the mapped code.
            extension.registerEmptyAsNullMiddleware(
                ["textDocument/foldingRange"],
                record,
            );
            registration.dispose();
            await sleep(2_000);
            extension.register([".yml"], {
                yamlDisabledFeatures: FOLDING_RANGES | DOCUMENT_SYMBOLS,
            });
            await sleep(5_000);
            const withWorkarounds = await observeAll(t, vscode);

            const compare = (description, key, state) => {
                for (const [place] of places) {
                    // Within the script, other highlights and selections than the textual ones are intended.
                    const kind =
                        place === "request, script" &&
                        (key === "highlights" || key === "selections")
                            ? "info"
                            : "claim";
                    const expected = before[place][key];
                    const actual = state[place][key];
                    const same =
                        JSON.stringify(expected) === JSON.stringify(actual);

                    t.check(
                        kind,
                        `${place}: ${description}`,
                        kind === "info" ? null : same,
                        same ? actual : { before: expected, after: actual },
                    );
                }
            };

            compare("same highlights of occurrences", "highlights", registered);
            compare("same outline symbols", "symbols", registered);
            compare(
                'same behavior of "Format Document" (incl. prompts)',
                "formatting",
                registered,
            );
            compare("same folding", "visibleLinesWhenFolded", registered);
            compare("same suggestions", "suggestions", registered);
            compare(
                'same behavior of "Format on Save"',
                "formatOnSave",
                registered,
            );
            compare('same "Expand Selection"', "selections", registered);
            compare("same diagnostics", "diagnostics", registered);
            compare(
                "with the middleware of the plan, the highlights are as before",
                "highlights",
                withMiddleware,
            );
            for (const key of [
                "highlights",
                "visibleLinesWhenFolded",
                "symbols",
            ]) {
                compare(
                    `with all workarounds, \`${key}\` as before`,
                    key,
                    withWorkarounds,
                );
            }
            t.check(
                "info",
                "responses of the server that the middleware received (number of entries)",
                null,
                [...new Set(responses)],
            );
            if (standIns) {
                await vscode.workspace
                    .getConfiguration("editor", { languageId: "yaml" })
                    .update(
                        "defaultFormatter",
                        "spike.bruno-mapper-spike",
                        vscode.ConfigurationTarget.Global,
                        true,
                    );
                const withDefaultFormatter = await observeAll(t, vscode);
                for (const key of ["formatting", "formatOnSave"]) {
                    compare(
                        `with a configured default formatter, \`${key}\` as before`,
                        key,
                        withDefaultFormatter,
                    );
                }
            }

            t.check("info", "all observations", null, {
                before,
                registered,
                withMiddleware,
                withWorkarounds,
            });
        },
    };
}

const bruFile = [
    "meta {",
    "  name: alpha",
    "}",
    "",
    "tests {",
    "  const alpha = 1;",
    "}",
    "",
].join("\n");

/**
 * Not part of the assumption: whether the same happens to the folding of `.bru` files. The TS 6 plugin results in
 * the same today, see `FINDINGS.md`.
 */
const bruFoldingScenario = {
    id: "a5-bru-folding",
    assumption: 5,
    title: "Folding in a `.bru` file",
    files: { "bruno.json": "{}", "main.bru": bruFile },
    vscodeOnly: true,
    deferRegistration: true,
    async run(t, { vscode, extension }) {
        const fold = async () =>
            foldAll(
                vscode,
                await vscode.window.showTextDocument(
                    await vscode.workspace.openTextDocument(t.path("main.bru")),
                ),
            );
        const before = await fold();

        extension.register([".bru"]);
        await sleep(8_000);
        const after = await fold();

        t.check(
            "info",
            "visible lines after folding everything, before and after the registration",
            null,
            { before, after },
        );
    },
};

module.exports = {
    files,
    requestYaml,
    places,
    observeAll,
    scenarios: [
        yamlScenario({
            id: "a5-yaml-only-typescript",
            title: "No other Yaml extension",
            standIns: false,
        }),
        yamlScenario({
            id: "a5-yaml-other-providers",
            title: "Another extension provides formatting, symbols and highlights for Yaml",
            standIns: true,
        }),
        bruFoldingScenario,
    ],
};
