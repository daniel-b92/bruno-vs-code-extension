// JSON-RPC server around `transform`, speaking the content mapper protocol over stdio.
// See `node_modules/typescript/schemas/contentmapper.schema.json`.
"use strict";

const fs = require("fs");
const path = require("path");
const { transform } = require("./transform");
const { createMessageConnection } = require("./jsonRpc");

const projects = new Map();

const connection = createMessageConnection(process.stdin, process.stdout);

connection.onRequest((method, params) => {
    switch (method) {
        case "initialize":
            return { positionEncoding: "utf-16", diagnosticSource: "bruno" };
        case "openProject":
            projects.set(params.projectHandle, params.options ?? {});
            log(params.options, { method, params });
            return {};
        case "closeProject":
            projects.delete(params.projectHandle);
            return null;
        case "transform": {
            const options = projects.get(params.projectHandle) ?? {};
            log(options, { method, fileName: params.fileName });
            return transform(params.fileName, params.content, options);
        }
        default:
            throw new Error(`Unknown method ${method}`);
    }
});

/** The harness reads this file for showing e.g. the compiler options of the project. */
function log(options, entry) {
    const logFile =
        options?.logFile ?? process.env.BRUNO_SPIKE_LOG ?? undefined;

    if (logFile) {
        fs.appendFileSync(path.resolve(logFile), JSON.stringify(entry) + "\n");
    }
}
