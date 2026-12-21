import type {
    EnvironmentContext,
    JestEnvironmentConfig,
} from "@jest/environment";
import { existsSync } from "fs";
import { TestEnvironment } from "jest-environment-node";
import { join, resolve, sep } from "path";

const pluginFolder = resolve(__dirname, "../..");
const bundlePath = join(pluginFolder, "out", "index.js");

/**
 * Additionally provides the built bundle of the plugin as `builtPlugin`, if the environment variable `TEST_TS_PLUGIN_BUNDLE` is `true`.
 * It is loaded here, since the environment is not subject to the module registry and the transforms of Jest.
 * So the bundle is loaded by Node, like the Typescript server does it.
 */
export default class BuiltPluginEnvironment extends TestEnvironment {
    constructor(config: JestEnvironmentConfig, context: EnvironmentContext) {
        super(config, context);

        if (process.env.TEST_TS_PLUGIN_BUNDLE == "true") {
            this.global.builtPlugin = loadBundle();
        }
    }
}

function loadBundle(): unknown {
    if (!existsSync(bundlePath)) {
        throw new Error(
            `The bundle of the plugin '${bundlePath}' does not exist. Build it first with 'npm run compile-ts-plugin'.`,
        );
    }

    const bundle: unknown = require("../../out/index.js");
    checkLoadedDependencies();

    return bundle;
}

/**
 * The repository contains more packages than the ones that are installed together with the published plugin,
 * so the bundle could load a package here that would be missing for users.
 */
function checkLoadedDependencies() {
    const { dependencies } = require("../../package.json");
    const dependencyFolders = Object.keys(dependencies).map(
        (name) => join(pluginFolder, "node_modules", name) + sep,
    );
    const unexpectedFiles = require.cache[bundlePath]!.children.map(
        ({ filename }) => filename,
    ).filter(
        (filename) =>
            !dependencyFolders.some((folder) => filename.startsWith(folder)),
    );

    if (unexpectedFiles.length > 0) {
        throw new Error(
            [
                "The bundle of the plugin loads files that are not part of its installed dependencies:",
                ...unexpectedFiles.map((filename) => `- ${filename}`),
                "Make sure that the packages are listed in the 'dependencies' of 'tsPlugin/package.json' and installed by running 'npm ci' in 'tsPlugin'.",
            ].join("\n"),
        );
    }
}
