// Assumption 6: the TS 6 server ignores `contentMappers` in a `tsconfig.json`: `npm run ts6 -- [scenario id prefix]`
//
// Runs VS Code with its built-in Typescript features and without the TS 7 extension, with and without the entry.
// The `plugin-*` scenarios also load the extension of this repository, i.e. its tsserver plugin. They need its
// build output (`npm run compile` and `npm run compile-ts-plugin` in the repository root).
// For the environment variables, see `run.js`.
"use strict";

const fs = require("fs");
const path = require("path");
const { downloadAndUnzipVSCode, runTests } = require("@vscode/test-electron");
const {
    bru,
    js,
    testUsingAllGlobals,
    collectionMarker,
} = require("../harness/scenarios");
const {
    createWorkspace,
    removeFolder,
    spikeFolder,
} = require("../harness/workspace");
const { writeReport } = require("../harness/report");

const mapperPackage = "@spike/bruno-content-mapper";
const repositoryRoot = path.resolve(spikeFolder, "../..");

/**
 * `checkJs` proves that the config is applied: without it, the error in the `.js` file (which has no
 * `// @ts-check`) is not reported.
 */
function getFiles({ entry, compilerOptions }) {
    const tsconfig = {
        compilerOptions: {
            allowJs: true,
            checkJs: true,
            noEmit: true,
            ...compilerOptions,
        },
        ...(entry && {
            contentMappers: [{ package: mapperPackage, extensions: [".bru"] }],
        }),
        include: ["**/*"],
    };

    return {
        "tsconfig.json": `${JSON.stringify(tsconfig, null, 4)}\n`,
        "bruno.json": collectionMarker,
        "file.js": js().replace("// @ts-check\n", ""),
        "main.bru": bru(...testUsingAllGlobals),
    };
}

const scenarios = [
    { id: "no-entry", title: "Without `contentMappers` (baseline)" },
    {
        id: "package-missing",
        title: "Entry, package not installed",
        entry: true,
    },
    {
        id: "package-installed",
        title: "Entry, package installed",
        entry: true,
        installed: true,
    },
    {
        id: "control-unknown-option",
        title: "Control: an unknown compiler option",
        compilerOptions: { unknownOption: true },
    },
    {
        id: "plugin-no-entry",
        title: "With the extension and its plugin, without `contentMappers` (baseline)",
        plugin: true,
    },
    {
        id: "plugin-package-missing",
        title: "With the plugin: entry, package not installed",
        plugin: true,
        entry: true,
    },
    {
        id: "plugin-package-installed",
        title: "With the plugin: entry, package installed",
        plugin: true,
        entry: true,
        installed: true,
    },
];

async function main() {
    const filter = process.argv[2] ?? "";
    const vscodeExecutablePath =
        process.env.VSCODE_PATH ?? (await downloadAndUnzipVSCode("stable"));
    const observations = new Map();
    let environment = {};

    for (const scenario of scenarios.filter((s) => s.id.startsWith(filter))) {
        const workspace = createWorkspace({
            files: getFiles(scenario),
            deps: { ".": "current" },
        });
        if (scenario.installed) {
            fs.cpSync(
                path.join(spikeFolder, "mapper"),
                workspace.path(`node_modules/${mapperPackage}`),
                { recursive: true },
            );
        }

        const userDataDirectory = path.join(workspace.base, "user-data");
        const resultFile = path.join(workspace.base, "result.json");
        const mapperLog = path.join(workspace.base, "mapper.log");
        fs.mkdirSync(path.join(userDataDirectory, "User"), { recursive: true });
        fs.writeFileSync(
            path.join(userDataDirectory, "User", "settings.json"),
            JSON.stringify({
                "js/ts.experimental.useTsgo": false,
                "js/ts.tsserver.log": "verbose",
                "typescript.tsserver.log": "verbose",
                "js/ts.tsserver.automaticTypeAcquisition.enabled": false,
                "telemetry.telemetryLevel": "off",
                "extensions.autoUpdate": false,
                "update.mode": "none",
            }),
        );

        try {
            await runTests({
                vscodeExecutablePath,
                extensionDevelopmentPath: [
                    path.join(__dirname, "standInExtension"),
                    ...(scenario.plugin ? [repositoryRoot] : []),
                ],
                extensionTestsPath: path.join(__dirname, "suiteTs6.js"),
                extensionTestsEnv: {
                    SPIKE_RESULT: resultFile,
                    SPIKE_USER_DATA: userDataDirectory,
                    SPIKE_PLUGIN: String(scenario.plugin ?? false),
                    BRUNO_SPIKE_LOG: mapperLog,
                },
                launchArgs: [
                    workspace.root,
                    `--extensions-dir=${path.join(workspace.base, "extensions")}`,
                    `--user-data-dir=${userDataDirectory}`,
                    "--disable-workspace-trust",
                    "--disable-telemetry",
                    ...(process.env.SPIKE_HEADLESS === "true"
                        ? ["--ozone-platform=headless", "--disable-gpu"]
                        : []),
                ],
            });
            const output = JSON.parse(fs.readFileSync(resultFile, "utf8"));
            environment = output.environment;
            observations.set(scenario.id, {
                ...output.observed,
                mapperStarted: fs.existsSync(mapperLog),
            });
        } finally {
            removeFolder(workspace.base);
        }
    }

    writeReport(
        filter ? `ts6-${filter}` : "ts6",
        environment,
        scenarios
            .filter((s) => observations.has(s.id))
            .map((s) => evaluate(s, observations)),
    );
}

/** Compares the observations of a scenario with the ones of its baseline. */
function evaluate({ id, title, plugin }, observations) {
    const observed = observations.get(id);
    const baseline = observations.get(plugin ? "plugin-no-entry" : "no-entry");
    const checks = [];
    const check = (kind, description, passed, value) =>
        checks.push({ kind, description, passed, observed: value });

    if (id.startsWith("control")) {
        check(
            "control",
            "an error in the `tsconfig.json` would be reported",
            observed.diagnostics["tsconfig.json"].length > 0,
            observed.diagnostics["tsconfig.json"],
        );
    } else {
        check(
            "control",
            "the `tsconfig.json` is applied to the `.js` file (`checkJs`)",
            observed.diagnostics["file.js"].some(({ code }) => code === 2322),
            observed.diagnostics["file.js"],
        );
        check(
            "claim",
            "no diagnostics in the `tsconfig.json`",
            observed.diagnostics["tsconfig.json"].length === 0,
            observed.diagnostics["tsconfig.json"],
        );
        check(
            "claim",
            "the mapper is not started",
            !observed.mapperStarted,
            observed.mapperStarted,
        );

        if (plugin) {
            check(
                "control",
                "the plugin provides the intellisense in the Bruno file",
                observed.hover.includes("getStatus") &&
                    observed.diagnostics["main.bru"].some(
                        ({ code }) => code === 2322,
                    ),
                {
                    hover: observed.hover,
                    diagnostics: observed.diagnostics["main.bru"],
                },
            );
        }

        if (baseline && observed !== baseline) {
            const relevant = ({ diagnostics, hover }) => ({
                diagnostics,
                hover,
            });
            check(
                "claim",
                "same diagnostics and hover as without the entry",
                JSON.stringify(relevant(observed)) ===
                    JSON.stringify(relevant(baseline)),
                {
                    without: relevant(baseline),
                    with: relevant(observed),
                },
            );
        }
    }

    check("info", "what the log of `tsserver` says", null, observed.log);

    return { id: `a6-${id}`, assumption: 6, title, checks };
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
