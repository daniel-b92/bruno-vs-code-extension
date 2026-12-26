// Runs the scenarios in VS Code with the TS 7 extension: `npm run vscode -- [scenario id prefix]`
//
// Environment variables:
// - `VSCODE_PATH`: executable of an installed VS Code. Without it, the latest stable version is downloaded.
// - `TS7_EXTENSION_PATH`: folder of an installed `TypeScriptTeam.native-preview` extension.
//   Without it, the one in `~/.vscode/extensions` is used or it is installed from the Marketplace.
// - `SPIKE_HEADLESS=true`: run without a window (Linux only).
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { downloadAndUnzipVSCode, runTests } = require("@vscode/test-electron");
const {
    createWorkspace,
    getTypeAcquisitionEnvironment,
    removeFolder,
    selectScenarios,
} = require("../harness/workspace");
const { writeReport } = require("../harness/report");
const {
    installTypescript7Extension,
} = require("./installTypescript7Extension");
const { scenarios: yamlScenarios } = require("./yamlScenarios");

/** For reading the user interface, see `workbench.js`. */
const debuggingPort = 9339;

async function main() {
    const filter = process.argv[2] ?? "";
    const vscodeExecutablePath =
        process.env.VSCODE_PATH ?? (await downloadAndUnzipVSCode("stable"));
    const extensionsDirectory = fs.mkdtempSync(
        path.join(os.tmpdir(), "bruno-spike-ext-"),
    );
    installTypescript7Extension(vscodeExecutablePath, extensionsDirectory);

    const results = [];
    let environment = {};

    for (const scenario of [
        ...selectScenarios(filter),
        ...yamlScenarios.filter((s) => s.id.startsWith(filter)),
    ]) {
        const workspace = createWorkspace(scenario);
        const userDataDirectory = path.join(workspace.base, "user-data");
        const resultFile = path.join(workspace.base, "result.json");
        const logFile = path.join(workspace.base, "mapper.log");

        fs.mkdirSync(path.join(userDataDirectory, "User"), { recursive: true });
        fs.writeFileSync(
            path.join(userDataDirectory, "User", "settings.json"),
            JSON.stringify({
                "js/ts.experimental.useTsgo": true,
                "js/ts.tsserver.automaticTypeAcquisition.enabled":
                    scenario.typeAcquisition ?? false,
                "telemetry.telemetryLevel": "off",
                "extensions.autoUpdate": false,
                "update.mode": "none",
            }),
        );

        try {
            await runTests({
                vscodeExecutablePath,
                extensionDevelopmentPath: path.join(__dirname, "extension"),
                extensionTestsPath: path.join(__dirname, "suite.js"),
                extensionTestsEnv: {
                    ...getTypeAcquisitionEnvironment(workspace),
                    SPIKE_SCENARIO: scenario.id,
                    SPIKE_EXTENSIONS: JSON.stringify(
                        scenario.extensions ?? [".bru"],
                    ),
                    SPIKE_DEFER_REGISTRATION: String(
                        scenario.deferRegistration ?? false,
                    ),
                    SPIKE_DEBUGGING_PORT: String(debuggingPort),
                    SPIKE_RESULT: resultFile,
                    SPIKE_MAPPER_LOG: logFile,
                    SPIKE_MAPPER_OPTIONS: JSON.stringify({
                        logFile,
                        runtimeDefinitionsPath:
                            workspace.runtimeDefinitionsPath,
                        ...scenario.mapperOptions?.(workspace),
                    }),
                },
                launchArgs: [
                    workspace.root,
                    `--extensions-dir=${extensionsDirectory}`,
                    `--user-data-dir=${userDataDirectory}`,
                    "--disable-workspace-trust",
                    "--disable-telemetry",
                    ...(scenario.vscodeOnly
                        ? [`--remote-debugging-port=${debuggingPort}`]
                        : []),
                    ...(process.env.SPIKE_HEADLESS === "true"
                        ? ["--ozone-platform=headless", "--disable-gpu"]
                        : []),
                ],
            });
            const output = JSON.parse(fs.readFileSync(resultFile, "utf8"));
            environment = output.environment;
            results.push(output.result);
        } finally {
            removeFolder(workspace.base);
        }
    }

    removeFolder(extensionsDirectory);
    writeReport(filter ? `vscode-${filter}` : "vscode", environment, results);
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
