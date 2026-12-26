// Creates the temporary workspaces of the scenarios. They are outside of the repository on purpose,
// so that neither its `tsconfig.json` nor its `node_modules/@types` can affect the results.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { scenarios } = require("./scenarios");
const { scenarios: projectScenarios } = require("./projectScenarios");

const spikeFolder = path.resolve(__dirname, "..");
const mapperPackageName = "@spike/bruno-content-mapper";

/**
 * @returns {{ base: string, root: string, runtimeDefinitionsPath: string, path: (relativePath: string) => string }}
 * `root` is the workspace folder, `runtimeDefinitionsPath` is located outside of it. With `installMapper`, the mapper
 * is installed as a package in its `node_modules`, so that a `tsconfig.json` can list it. `omittedDeps` are packages that
 * are missing in all `deps`.
 */
function createWorkspace({
    files,
    deps = {},
    omittedDeps = [],
    installMapper = false,
}) {
    const base = fs.realpathSync.native(
        fs.mkdtempSync(path.join(os.tmpdir(), "bruno-spike-")),
    );
    const root = path.join(base, "ws");

    for (const [relativePath, content] of Object.entries(files)) {
        writeFile(path.join(root, relativePath), content);
    }

    for (const [folder, variant] of Object.entries(deps)) {
        const source = path.join(
            spikeFolder,
            "collection-deps",
            variant,
            "node_modules",
        );

        if (!fs.existsSync(source)) {
            throw new Error(`Missing ${source}, run "npm run setup" first.`);
        }

        fs.cpSync(source, path.join(root, folder, "node_modules"), {
            recursive: true,
        });
        for (const packageName of omittedDeps) {
            removeFolder(path.join(root, folder, "node_modules", packageName));
        }
    }

    if (installMapper) {
        fs.cpSync(
            path.join(spikeFolder, "mapper"),
            path.join(root, "node_modules", mapperPackageName),
            { recursive: true },
        );
    }

    // Like the installation folder of an extension, with characters that are common in (Windows) user folders.
    // `SPIKE_RUNTIME_DIR` allows e.g. testing another drive on Windows.
    const runtimeDefinitionsFolder = process.env.SPIKE_RUNTIME_DIR
        ? path.resolve(process.env.SPIKE_RUNTIME_DIR)
        : path.join(base, "O'Brien ext (ü & co)");
    const runtimeDefinitionsPath = path.join(
        runtimeDefinitionsFolder,
        "bruno-runtime.d.ts",
    );
    writeFile(
        runtimeDefinitionsPath,
        fs.readFileSync(
            path.join(spikeFolder, "mapper", "bruno-runtime.d.ts"),
            "utf8",
        ),
    );

    return {
        base,
        root,
        runtimeDefinitionsPath,
        path: (relativePath) => path.join(root, relativePath),
    };
}

/**
 * The scenarios with automatic type acquisition need `npm` and network access,
 * so they only run with `SPIKE_ATA=true`.
 */
function selectScenarios(idPrefix) {
    return [...scenarios, ...projectScenarios].filter(
        (s) =>
            s.id.startsWith(idPrefix) &&
            (!s.typeAcquisition || process.env.SPIKE_ATA === "true"),
    );
}

/** Keeps the downloaded types within the workspace, so that every run starts without them. */
function getTypeAcquisitionEnvironment({ base }) {
    return {
        XDG_CACHE_HOME: path.join(base, "cache"),
        LOCALAPPDATA: path.join(base, "cache"),
        npm_config_cache: path.join(base, "npm-cache"),
    };
}

/** With retries, since Windows keeps folders locked for a moment after the processes using them have ended. */
function removeFolder(folder) {
    fs.rmSync(folder, {
        recursive: true,
        force: true,
        maxRetries: 20,
        retryDelay: 200,
    });
}

function writeFile(file, content) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
}

module.exports = {
    createWorkspace,
    getTypeAcquisitionEnvironment,
    removeFolder,
    selectScenarios,
    spikeFolder,
    mapperPackageName,
};
