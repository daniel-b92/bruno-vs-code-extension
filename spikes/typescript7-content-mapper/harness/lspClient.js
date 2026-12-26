// Drives `tsc --lsp` the way the TS 7 extension for VS Code does, including the registration of the content mapper
// for the inferred project (`custom/setContentMapperContributions`, see the bundle of the extension).
"use strict";

const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const { pathToFileURL, fileURLToPath } = require("url");
const { createMessageConnection } = require("../mapper/jsonRpc");
const { applyTextEdits } = require("./textEdits");

const mapperFolder = path.resolve(__dirname, "../mapper");

/**
 * With `typeAcquisition`, the server downloads missing `@types` packages (automatic type acquisition, enabled by
 * default in VS Code). It needs `npm` and network access then. Disabled by default, so that the results do not
 * depend on the network.
 */
async function startLspDriver({
    rootFolder,
    mapperOptions,
    typeAcquisition = false,
    env = {},
    extensions = [".bru"],
}) {
    const server = spawn(getTscExecutable(), ["--lsp", "--stdio"], {
        cwd: rootFolder,
        env: { ...process.env, ...env },
        stdio: ["pipe", "pipe", "pipe"],
    });
    let stderr = "";
    server.stderr.on("data", (data) => (stderr += data));

    const connection = createMessageConnection(server.stdout, server.stdin);
    const configuration = {
        "js/ts": {
            tsserver: {
                automaticTypeAcquisition: { enabled: typeAcquisition },
            },
        },
    };
    connection.onRequest((method, params) =>
        method === "workspace/configuration"
            ? params.items.map(({ section }) => configuration[section] ?? null)
            : null,
    );

    const rootUri = pathToFileURL(rootFolder).href;
    const { serverInfo } = await connection.sendRequest("initialize", {
        processId: process.pid,
        rootUri,
        workspaceFolders: [{ uri: rootUri, name: "workspace" }],
        capabilities: {
            textDocument: {
                diagnostic: {},
                hover: { contentFormat: ["plaintext"] },
                definition: {},
                codeAction: {
                    codeActionLiteralSupport: {
                        codeActionKind: { valueSet: ["quickfix", "source"] },
                    },
                },
            },
            workspace: { configuration: true },
        },
        initializationOptions: {
            runExternalCode: true,
            nodeExecutablePath: process.execPath,
        },
    });
    connection.sendNotification("initialized", {});

    const contributions = [
        {
            contributorId: "spike.bruno",
            extensions,
            inferredProjectContribution: {
                options: mapperOptions,
                manifest: {
                    name: "@spike/bruno-content-mapper",
                    version: "0.0.1",
                    exec: [
                        process.execPath,
                        path.join(mapperFolder, "server.js"),
                    ],
                    cwd: mapperFolder,
                },
            },
        },
    ];
    await connection.sendRequest("custom/setContentMapperContributions", {
        contributions,
        openDocuments: [],
    });

    const uriOf = (file) => pathToFileURL(file).href;
    /** The open documents with their current content. */
    const open = new Map();

    return {
        serverVersion: serverInfo?.version,
        getStderr: () => stderr,

        async open(file) {
            const document = {
                version: 1,
                text: fs.readFileSync(file, "utf8"),
            };
            open.set(file, document);
            connection.sendNotification("textDocument/didOpen", {
                textDocument: {
                    uri: uriOf(file),
                    languageId: getLanguageId(file),
                    ...document,
                },
            });

            // Like the extension, which synchronizes the contributions when a mapped document is opened.
            if (!file.endsWith(".js")) {
                await connection.sendRequest(
                    "custom/setContentMapperContributions",
                    {
                        contributions,
                        openDocuments: [...open.keys()].map((f) => ({
                            uri: uriOf(f),
                        })),
                    },
                );
            }
        },

        async close(file) {
            open.delete(file);
            connection.sendNotification("textDocument/didClose", {
                textDocument: { uri: uriOf(file) },
            });
        },

        async diagnostics(file) {
            const report = await connection.sendRequest(
                "textDocument/diagnostic",
                { textDocument: { uri: uriOf(file) } },
            );

            // Errors only, so that e.g. hints for unused variables are left out.
            return report.items
                .filter(({ severity }) => severity === 1)
                .map(({ range, code, message }) => ({
                    line: range.start.line,
                    code,
                    message,
                }));
        },

        async hover(file, position) {
            const hover = await connection.sendRequest("textDocument/hover", {
                textDocument: { uri: uriOf(file) },
                position,
            });
            const contents = hover?.contents;

            return contents
                ? [contents]
                      .flat()
                      .map((c) => c.value ?? c)
                      .join("\n")
                : "";
        },

        async definitions(file, position) {
            const result = await connection.sendRequest(
                "textDocument/definition",
                { textDocument: { uri: uriOf(file) }, position },
            );

            return [result ?? []]
                .flat()
                .map((location) =>
                    fileURLToPath(location.uri ?? location.targetUri),
                );
        },

        /**
         * The quick fixes for the errors of the file, with their text edits per absolute file name. Only the
         * requested kind, so that e.g. "organize imports" is left out.
         */
        async codeActions(file) {
            const uri = uriOf(file);
            const { items } = await connection.sendRequest(
                "textDocument/diagnostic",
                { textDocument: { uri } },
            );
            const actions = [];

            for (const diagnostic of items) {
                const result = await connection.sendRequest(
                    "textDocument/codeAction",
                    {
                        textDocument: { uri },
                        range: diagnostic.range,
                        context: {
                            diagnostics: [diagnostic],
                            only: ["quickfix"],
                        },
                    },
                );

                for (const { title, edit } of result ?? []) {
                    actions.push({
                        title,
                        code: diagnostic.code,
                        line: diagnostic.range.start.line,
                        edits: toEditsPerFile(edit),
                    });
                }
            }

            return actions;
        },

        /** The edits of the `source.*` actions of the given kind, like VS Code requests them on save. */
        async sourceActions(file, kind) {
            const start = { line: 0, character: 0 };
            const result = await connection.sendRequest(
                "textDocument/codeAction",
                {
                    textDocument: { uri: uriOf(file) },
                    range: { start, end: start },
                    context: { diagnostics: [], only: [kind] },
                },
            );

            return (result ?? []).map(({ title, edit }) => ({
                title,
                edits: toEditsPerFile(edit),
            }));
        },

        /** Applies the edits to the open document and returns its new content. */
        async applyEdits(file, edits) {
            const document = open.get(file);
            document.text = applyTextEdits(document.text, edits);
            document.version++;
            connection.sendNotification("textDocument/didChange", {
                textDocument: { uri: uriOf(file), version: document.version },
                contentChanges: [{ text: document.text }],
            });

            return document.text;
        },

        /** The `tsconfig.json` of the project that the open file belongs to, empty for the inferred project. */
        async projectOf(file) {
            const info = await connection.sendRequest("custom/projectInfo", {
                textDocument: { uri: uriOf(file) },
            });

            return info?.configFilePath ?? "";
        },

        async dispose() {
            await connection.sendRequest("shutdown");
            const exited = new Promise((resolve) =>
                server.once("exit", resolve),
            );
            connection.sendNotification("exit");
            server.kill();
            await exited;
        },
    };
}

function getLanguageId(file) {
    if (file.endsWith(".js")) {
        return "javascript";
    }

    return file.endsWith(".yml") ? "yaml" : "bru";
}

/** Flattens a `WorkspaceEdit` to the edits per absolute file name. */
function toEditsPerFile(workspaceEdit) {
    const changes = [
        ...Object.entries(workspaceEdit?.changes ?? {}),
        ...(workspaceEdit?.documentChanges ?? []).map(
            ({ textDocument, edits }) => [textDocument?.uri, edits],
        ),
    ];

    return Object.fromEntries(
        changes.map(([uri, edits]) => [fileURLToPath(uri), edits]),
    );
}

/** The native `tsc` executable of the platform, so that no shell is needed (also on Windows). */
function getTscExecutable() {
    const platformPackage = require.resolve(
        `@typescript/typescript-${process.platform}-${process.arch}/package.json`,
        { paths: [path.dirname(require.resolve("typescript/package.json"))] },
    );

    return path.join(
        path.dirname(platformPackage),
        "lib",
        process.platform === "win32" ? "tsc.exe" : "tsc",
    );
}

module.exports = { startLspDriver, getTscExecutable, mapperFolder };
