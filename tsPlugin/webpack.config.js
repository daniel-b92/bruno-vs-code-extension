//@ts-check

"use strict";

const path = require("path");

/**@type {import('webpack').Configuration}*/
const config = {
    target: "node",

    entry: "./src/index.ts",
    output: {
        path: path.resolve(__dirname, "out"),
        filename: "index.js",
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
            "@global_shared": path.resolve(
                path.dirname(__dirname),
                "shared/index.ts",
            ),
        },
    },
    module: {
        rules: [
            {
                // Lets webpack remove the modules of `shared` that the plugin does not use (e.g. the file watchers),
                // since they are only referenced via the barrel file of `shared`.
                include: path.resolve(path.dirname(__dirname), "shared"),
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
