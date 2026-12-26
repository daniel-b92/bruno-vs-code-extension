// Runs the scenarios of the assumptions 2, 4, 8 and 9 with `tsc -p` and a `tsconfig.json` (tier 2 of the plan):
// `npm run tsc -- [scenario id prefix]`
// Unlike the editor, `tsc` reports all errors, including the ones of supplemental scripts and `.d.ts` files.
"use strict";

const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { scenarios, canaryMessage } = require("./scenarios");
const { scenarios: projectScenarios } = require("./projectScenarios");
const { createWorkspace, removeFolder } = require("./workspace");
const { getTscExecutable, mapperFolder } = require("./lspClient");
const { writeReport } = require("./report");

const manyFiles = scenarios.filter(
    // `tsc` never acquires types.
    ({ id, typeAcquisition }) =>
        id.startsWith("a2-") && !id.endsWith("other-files") && !typeAcquisition,
);
const findScenario = (id) => manyFiles.find((s) => s.id === id);

/** Settings of a user's `tsconfig.json` that could affect the declarations of the supplemental scripts. */
const moduleDetectionForce = [
    ["a2-tsc-force-var", "`moduleDetection: force` with `declare var`", {}],
    [
        "a2-tsc-force-declare-global",
        "`moduleDetection: force` with `declare global`",
        { declarations: "declareGlobal" },
    ],
].map(([id, title, mapperOptions]) => ({
    ...findScenario("a2-many-files"),
    id,
    title,
    mapperOptions: () => mapperOptions,
    compilerOptions: { moduleDetection: "force" },
}));

/** The same settings and others that could conflict with the types that are shipped with the mapper. */
const shippedTypes = [
    [
        "many-files",
        "tsc-force",
        "`moduleDetection: force`",
        { moduleDetection: "force" },
    ],
    [
        "own-chai",
        "tsc-own-chai-skip-lib-check",
        "own `chai` in different versions, with `skipLibCheck`",
        { skipLibCheck: true },
    ],
    [
        "no-types",
        "tsc-types-mocha",
        '`"types": ["mocha"]` with another version of `@types/mocha`',
        { types: ["mocha"], skipLibCheck: true },
        { ".": "older" },
    ],
].map(([base, id, title, compilerOptions, deps]) => {
    const scenario = findScenario(`a2-shipped-${base}`);

    return {
        ...scenario,
        id: `a2-shipped-${id}`,
        title: `Alternative 3 (types shipped with the mapper): ${title}`,
        compilerOptions,
        deps: deps ?? scenario.deps,
    };
});

/** Whether the errors within the type packages of different versions disappear with `skipLibCheck`. */
const skipLibCheck = {
    ...findScenario("a2-two-versions"),
    id: "a2-tsc-two-versions-skip-lib-check",
    title: "Different versions with `skipLibCheck`",
    compilerOptions: { skipLibCheck: true },
};

function main() {
    const filter = process.argv[2] ?? "";
    const results = [
        ...[
            ...manyFiles,
            ...moduleDetectionForce,
            skipLibCheck,
            ...shippedTypes,
        ]
            .filter((s) => s.id.startsWith(filter))
            .map(run),
        ...synthesizedCode
            .filter((s) => s.id.startsWith(filter))
            .map(runSynthesizedCode),
        ...projectScenarios
            .filter((s) => s.tsc && s.id.startsWith(filter))
            .map(runProject),
    ];

    writeReport(
        filter ? `tsc-${filter}` : "tsc",
        {
            typescript: spawnSync(getTscExecutable(), ["--version"], {
                encoding: "utf8",
            }).stdout.trim(),
        },
        results,
    );
}

/** Assumption 4: errors in synthesized code with and without "ignore" directives. */
const synthesizedCode = scenarios.filter(({ id }) => id.startsWith("a4-"));

function runSynthesizedCode(scenario) {
    const { id, assumption, title, files } = scenario;
    const bruFiles = Object.keys(files).filter((f) => f.endsWith(".bru"));
    const ignores = scenario.mapperOptions().ignoreSynthesized !== undefined;

    // `tsc` skips type checking for the whole program after a syntax error, so every broken file is checked alone.
    if (id.startsWith("a4-syntax-errors")) {
        const checks = bruFiles.map((file) => {
            const workspaceFiles = { "bruno.json": files["bruno.json"] };
            workspaceFiles[file] = files[file];
            const errors = check({ ...scenario, files: workspaceFiles });

            return {
                kind: "info",
                description: `${file}: errors reported by \`tsc\``,
                passed: null,
                observed: errors,
            };
        });

        return { id, assumption, title, checks };
    }

    const errors = check(scenario);
    const others = errors.filter((line) => !line.includes(canaryMessage));
    const isUntyped = id.startsWith("a4-supplemental");

    return {
        id,
        assumption,
        title,
        checks: [
            {
                kind: "control",
                description: "every Bruno file is type checked (canary)",
                passed: errors.length - others.length === bruFiles.length,
                observed: `${errors.length - others.length} of ${bruFiles.length}`,
            },
            {
                kind: ignores ? "claim" : "control",
                description: isUntyped
                    ? "no errors for the supplemental scripts"
                    : ignores
                      ? "only the errors of the user code are reported"
                      : "without directives, the errors in the synthesized code are reported",
                passed: ignores
                    ? others.length === (isUntyped ? 0 : 2)
                    : others.length > 2,
                observed: others,
            },
        ],
    };
}

/** Assumptions 8 and 9: the scenarios bring their own configs and checks. */
function runProject(scenario) {
    const { id, assumption, title, tsc } = scenario;
    const checks = tsc.flatMap(({ project, check }) => {
        const workspace = createWorkspace(scenario);
        const output = runCompiler(workspace.root, [
            "-p",
            project,
            "--listFiles",
        ]);
        const listed = output
            // The files of the program, without the libraries and type packages.
            .filter((line) => path.isAbsolute(line))
            .map((line) => path.relative(workspace.root, line))
            .filter(
                (file) =>
                    !file.startsWith("..") && !file.includes("node_modules"),
            );
        removeFolder(workspace.base);

        return check({
            files: listed,
            errors: output.filter((line) => /error TS\d+/.test(line)),
        });
    });

    return { id, assumption, title, checks };
}

function runCompiler(cwd, args) {
    const { stdout, stderr } = spawnSync(
        getTscExecutable(),
        [...args, "--runExternalCode", "--pretty", "false"],
        { cwd, encoding: "utf8" },
    );

    return `${stdout}${stderr}`.split(/\r?\n/);
}

function run(scenario) {
    const errorLines = check(scenario);
    const canaries = errorLines.filter((line) => line.includes(canaryMessage));
    const others = errorLines.filter((line) => !line.includes(canaryMessage));
    const bruFiles = Object.keys(scenario.files).filter((f) =>
        f.endsWith(".bru"),
    );
    // Only one example per error code and top-level folder, to keep the report short.
    const examples = new Map(
        others.map((line) => [
            `${line.split("/")[0]} ${/TS\d+/.exec(line)[0]}`,
            line,
        ]),
    );
    const expectClean = !scenario.id.startsWith("a2-control");

    return {
        id: scenario.id,
        assumption: scenario.assumption,
        title: scenario.title,
        checks: [
            {
                kind: "control",
                description: "every Bruno file is type checked (canary)",
                passed: canaries.length === bruFiles.length,
                observed: `${canaries.length} of ${bruFiles.length}`,
            },
            {
                kind: expectClean ? "claim" : "control",
                description: expectClean
                    ? "no other errors"
                    : "the duplicate declarations are reported",
                passed: expectClean ? others.length === 0 : others.length > 0,
                observed: {
                    errorCount: others.length,
                    examples: [...examples.values()].slice(0, 6),
                },
            },
        ],
    };
}

/** Runs `tsc` in a workspace of the scenario and returns the lines of the errors. */
function check(scenario) {
    const workspace = createWorkspace(scenario);
    const packageName = "@spike/bruno-content-mapper";
    fs.cpSync(mapperFolder, workspace.path(`node_modules/${packageName}`), {
        recursive: true,
    });
    fs.writeFileSync(
        workspace.path("tsconfig.json"),
        JSON.stringify({
            compilerOptions: {
                noEmit: true,
                allowJs: true,
                module: "esnext",
                moduleResolution: "bundler",
                ...scenario.compilerOptions,
            },
            contentMappers: [
                {
                    package: packageName,
                    extensions: [".bru"],
                    options: {
                        runtimeDefinitionsPath:
                            workspace.runtimeDefinitionsPath,
                        ...scenario.mapperOptions?.(workspace),
                    },
                },
            ],
            include: ["**/*"],
        }),
    );

    const output = runCompiler(workspace.root, ["-p", "tsconfig.json"]);
    removeFolder(workspace.base);

    return output.filter((line) => /error TS\d+/.test(line));
}

main();
