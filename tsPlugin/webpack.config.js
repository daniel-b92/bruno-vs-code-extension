//@ts-check

"use strict";

const path = require("path");

const repositoryFolder = path.dirname(__dirname);
const outputFolder = path.resolve(__dirname, "out");
const outputFileName = "index.js";

/**
 * The plugin must only contain code that works synchronously within the Typescript server, e.g. no file system access, file watchers or globbing.
 * Such code is usually not found by type checks or tests, since it would just be bundled together with the rest of `shared`.
 * Therefore, the build fails if the bundle contains other sources than the ones allowed here (see `BundleContentsCheckPlugin`).
 */
const bundleContentRules = {
    /** Node built-ins and packages that the bundle may load at runtime. Only `yaml` is installed as a dependency of the plugin. */
    allowedExternals: ["path", "yaml"],
    /** Packages from `node_modules` that may be part of the bundle. */
    allowedBundledPackages: ["acorn"],
    /** Folders (relative to the repository root) whose files may be part of the bundle. */
    allowedFolders: ["tsPlugin/src", "shared"],
    /** Folders within the allowed ones whose files must not be part of the bundle. */
    forbiddenFolders: ["shared/fileSystemCache", "shared/_testingUtils"],
};

/**
 * Checks the sources listed in the source map of the bundle against the `bundleContentRules`.
 */
class BundleContentsCheckPlugin {
    /** @param {import('webpack').Compiler} compiler */
    apply(compiler) {
        const name = BundleContentsCheckPlugin.name;
        const { Compilation, WebpackError } = compiler.webpack;

        compiler.hooks.thisCompilation.tap(name, (compilation) => {
            compilation.hooks.processAssets.tap(
                // The source map is created in an earlier stage.
                { name, stage: Compilation.PROCESS_ASSETS_STAGE_ANALYSE },
                () => {
                    const sourceMapName = `${outputFileName}.map`;
                    const sourceMap = compilation.getAsset(sourceMapName);

                    if (!sourceMap) {
                        compilation.errors.push(
                            new WebpackError(
                                `The contents of the bundle cannot be checked, since the source map '${sourceMapName}' is missing.`,
                            ),
                        );
                        return;
                    }

                    /** @type {{ sources: string[] }} */
                    const { sources } = JSON.parse(
                        sourceMap.source.source().toString(),
                    );
                    const unexpectedSources = sources.filter(
                        (source) => !isExpectedSourceInBundle(source),
                    );

                    if (unexpectedSources.length > 0) {
                        compilation.errors.push(
                            new WebpackError(
                                [
                                    "The bundle contains unexpected sources:",
                                    ...unexpectedSources.map(
                                        (source) => `- ${source}`,
                                    ),
                                    "The plugin must only contain code that works synchronously within the Typescript server (see the section 'Build' in the README).",
                                    "If the sources are really needed, extend the 'bundleContentRules' in 'webpack.config.js'.",
                                ].join("\n"),
                            ),
                        );
                    }
                },
            );
        });
    }
}

/**
 * @param {string} source A source from the source map, relative to the output folder (see `devtoolModuleFilenameTemplate`).
 */
function isExpectedSourceInBundle(source) {
    if (/^(\.\.\/)+webpack\/(bootstrap$|runtime\/)/.test(source)) {
        return true;
    }

    const externalModule = /^(\.\.\/)+external (\S+ )?"(.+)"$/.exec(
        source,
    )?.[3];

    if (externalModule != undefined) {
        return bundleContentRules.allowedExternals.includes(
            externalModule.replace(/^node:/, ""),
        );
    }

    const pathInRepository = path
        .relative(repositoryFolder, path.resolve(outputFolder, source))
        .split(path.sep)
        .join("/");
    const bundledPackage = /(^|\/)node_modules\/((@[^/]+\/)?[^/]+)\//.exec(
        pathInRepository,
    )?.[2];

    if (bundledPackage != undefined) {
        return bundleContentRules.allowedBundledPackages.includes(
            bundledPackage,
        );
    }

    const isInFolder = (/** @type {string} */ folder) =>
        pathInRepository.startsWith(`${folder}/`);

    return (
        bundleContentRules.allowedFolders.some(isInFolder) &&
        !bundleContentRules.forbiddenFolders.some(isInFolder) &&
        !pathInRepository.endsWith(".test.ts")
    );
}

/**@type {import('webpack').Configuration}*/
const config = {
    target: "node",

    entry: "./src/index.ts",
    output: {
        path: outputFolder,
        filename: outputFileName,
        // The Typescript server expects the module to be the factory function itself.
        library: { type: "commonjs2", export: "default" },
        devtoolModuleFilenameTemplate: "../[resource-path]",
    },
    devtool: "source-map",
    // Node built-ins and the packages that are installed together with the plugin are not part of the bundle.
    // The Typescript module is never imported at runtime, since the Typescript server passes it to the plugin (see `typescriptModule.ts`).
    externals: {
        fs: "commonjs fs",
        "fs/promises": "commonjs fs/promises",
        path: "commonjs path",
        util: "commonjs util",
        yaml: "commonjs yaml",
        typescript: "commonjs typescript",
        "typescript/lib/tsserverlibrary":
            "commonjs typescript/lib/tsserverlibrary",
    },
    resolve: {
        extensions: [".ts", ".js"],
        alias: {
            "@global_shared": path.resolve(repositoryFolder, "shared/index.ts"),
        },
    },
    plugins: [new BundleContentsCheckPlugin()],
    module: {
        rules: [
            {
                // Lets webpack remove the modules of `shared` that the plugin does not use (e.g. the file watchers),
                // since they are only referenced via the barrel file of `shared`.
                include: path.resolve(repositoryFolder, "shared"),
                sideEffects: false,
            },
            {
                test: /\.ts$/,
                exclude: /node_modules/,
                use: {
                    loader: "ts-loader",
                    options: {
                        // The sources of `shared` are bundled as ES modules, so that code that is not used by the plugin can be removed from the bundle.
                        compilerOptions: { module: "esnext" },
                    },
                },
            },
        ],
    },
};
module.exports = config;
