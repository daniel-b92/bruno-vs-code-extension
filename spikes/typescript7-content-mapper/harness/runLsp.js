// Runs the scenarios against `tsc --lsp`: `npm run lsp -- [scenario id prefix]`
"use strict";

const path = require("path");
const {
    createWorkspace,
    getTypeAcquisitionEnvironment,
    removeFolder,
    selectScenarios,
} = require("./workspace");
const { startLspDriver } = require("./lspClient");
const { runScenario } = require("./runScenario");
const { writeReport } = require("./report");

async function main() {
    const filter = process.argv[2] ?? "";
    const results = [];
    let serverVersion;

    for (const scenario of selectScenarios(filter)) {
        const workspace = createWorkspace(scenario);
        const logFile = path.join(workspace.base, "mapper.log");
        // A new server per scenario, since the set of open files determines the program.
        const driver = await startLspDriver({
            rootFolder: workspace.root,
            typeAcquisition: scenario.typeAcquisition,
            extensions: scenario.extensions,
            env: getTypeAcquisitionEnvironment(workspace),
            mapperOptions: {
                logFile,
                runtimeDefinitionsPath: workspace.runtimeDefinitionsPath,
                ...scenario.mapperOptions?.(workspace),
            },
        });
        serverVersion = driver.serverVersion;

        try {
            results.push(
                await runScenario(scenario, workspace, driver, logFile),
            );
        } finally {
            await driver.dispose();
            removeFolder(workspace.base);
        }
    }

    writeReport(
        filter ? `lsp-${filter}` : "lsp",
        { typescript: serverVersion },
        results,
    );
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
