// Assumption 5 with the extension of this repository: `npm run yaml-real`
//
// The extension has providers of its own for `.yml` files (e.g. a formatter), and its TS 6 plugin is also
// contributed for `yaml`. So the same files are observed with the extension on the TS 6 server (today) and on the
// TS 7 server with the mapper registered for `.yml`. Needs the build output, see `runTs6.js`.
// For the environment variables, see `run.js`.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { downloadAndUnzipVSCode, runTests } = require("@vscode/test-electron");
const {
    createWorkspace,
    removeFolder,
    spikeFolder,
} = require("../harness/workspace");
const { writeReport } = require("../harness/report");
const {
    installTypescript7Extension,
} = require("./installTypescript7Extension");
const { files, places } = require("./yamlScenarios");

const debuggingPort = 9341;

async function main() {
    const vscodeExecutablePath =
        process.env.VSCODE_PATH ?? (await downloadAndUnzipVSCode("stable"));
    const results = [];
    let environment = {};

    for (const standIns of [false, true]) {
        const observed = {};
        const run = async (server, defaultFormatter) => {
            const output = await launch(
                vscodeExecutablePath,
                server,
                standIns,
                defaultFormatter,
            );
            environment = { ...environment, ...output.environment };

            return output.observed;
        };
        for (const server of ["ts6", "ts7"]) {
            observed[server] = await run(server);
        }
        results.push(evaluate(standIns, observed));

        if (!standIns) {
            const { publisher, name } = require("../../../package.json");
            const ts7 = await run("ts7", `${publisher}.${name}`);
            results.push({
                ...evaluate(standIns, { ts6: observed.ts6, ts7 }),
                id: "a5-real-default-formatter",
                title: "The extension is configured as default formatter for Yaml on TS 7, no other Yaml extension",
            });
        }
    }

    writeReport("yaml-real", environment, results);
}

async function launch(
    vscodeExecutablePath,
    server,
    standIns,
    defaultFormatter,
) {
    const workspace = createWorkspace({ files });
    const userDataDirectory = path.join(workspace.base, "user-data");
    const extensionsDirectory = path.join(workspace.base, "extensions");
    const resultFile = path.join(workspace.base, "result.json");
    const isTs7 = server === "ts7";

    fs.mkdirSync(extensionsDirectory, { recursive: true });
    fs.mkdirSync(path.join(userDataDirectory, "User"), { recursive: true });
    fs.writeFileSync(
        path.join(userDataDirectory, "User", "settings.json"),
        JSON.stringify({
            "js/ts.experimental.useTsgo": isTs7,
            "js/ts.tsserver.automaticTypeAcquisition.enabled": false,
            "telemetry.telemetryLevel": "off",
            "extensions.autoUpdate": false,
            "update.mode": "none",
            ...(defaultFormatter && {
                "[yaml]": { "editor.defaultFormatter": defaultFormatter },
            }),
        }),
    );
    if (isTs7) {
        installTypescript7Extension(vscodeExecutablePath, extensionsDirectory);
    }

    try {
        await runTests({
            vscodeExecutablePath,
            extensionDevelopmentPath: [
                path.join(__dirname, "standInExtension"),
                path.resolve(spikeFolder, "../.."),
                ...(isTs7 ? [path.join(__dirname, "extension")] : []),
            ],
            extensionTestsPath: path.join(__dirname, "suiteYamlReal.js"),
            extensionTestsEnv: {
                SPIKE_RESULT: resultFile,
                SPIKE_SERVER: server,
                SPIKE_STAND_INS: String(standIns),
                SPIKE_DEBUGGING_PORT: String(debuggingPort),
                SPIKE_DEFER_REGISTRATION: "true",
                SPIKE_MAPPER_OPTIONS: "{}",
            },
            launchArgs: [
                workspace.root,
                `--extensions-dir=${extensionsDirectory}`,
                `--user-data-dir=${userDataDirectory}`,
                `--remote-debugging-port=${debuggingPort}`,
                "--disable-workspace-trust",
                "--disable-telemetry",
                ...(process.env.SPIKE_HEADLESS === "true"
                    ? ["--ozone-platform=headless", "--disable-gpu"]
                    : []),
            ],
        });

        return JSON.parse(fs.readFileSync(resultFile, "utf8"));
    } finally {
        removeFolder(workspace.base);
    }
}

/** Compares what is shown with the TS 7 server to what is shown today. */
function evaluate(standIns, { ts6, ts7 }) {
    const checks = [
        {
            kind: "control",
            description:
                "Typescript handles the script of the request on both servers",
            passed: ts6.handled && ts7.handled,
            observed: { ts6: ts6.handled, ts7: ts7.handled },
        },
    ];

    for (const [place] of places) {
        for (const key of Object.keys(ts6.observations[place])) {
            const today = ts6.observations[place][key];
            const migrated = ts7.observations[place][key];
            const middleware = ts7.withMiddleware[place][key];
            const same = JSON.stringify(today) === JSON.stringify(migrated);

            checks.push({
                kind: "claim",
                description: `${place}: \`${key}\` as today`,
                passed: same,
                observed: same
                    ? today
                    : {
                          today,
                          typescript7: migrated,
                          typescript7WithHighlightMiddleware: middleware,
                      },
            });
        }
    }

    checks.push({
        kind: "info",
        description: "all observations",
        passed: null,
        observed: { ts6, ts7 },
    });

    return {
        id: `a5-real-${standIns ? "other-providers" : "only-extension"}`,
        assumption: 5,
        title: standIns
            ? "The extension and stand-ins for another Yaml extension"
            : "The extension, no other Yaml extension",
        checks,
    };
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
