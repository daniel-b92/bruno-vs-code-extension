// Minimal version of tier 1 of the plan: registers the bundled mapper with the TS 7 extension.
"use strict";

const path = require("path");
const vscode = require("vscode");
const { registerStandInProviders } = require("../standInExtension/standIns");

const mapperFolder = path.resolve(__dirname, "../../mapper");

async function activate(context) {
    const typescript7 = vscode.extensions.getExtension(
        "TypeScriptTeam.native-preview",
    );
    const api = await typescript7.activate();
    const subscribe = (disposable) => context.subscriptions.push(disposable);

    const register = (extensions, additionalOptions) => {
        const registration = api.registerContentMappers(
            "spike.bruno-mapper-spike",
            [
                {
                    extensions,
                    inferredProjectContribution: {
                        options: {
                            ...JSON.parse(process.env.SPIKE_MAPPER_OPTIONS),
                            ...additionalOptions,
                        },
                        manifest: {
                            name: "@spike/bruno-content-mapper",
                            version: "0.0.1",
                            exec: [
                                process.execPath,
                                path.join(mapperFolder, "server.js"),
                            ],
                            cwd: vscode.Uri.file(mapperFolder),
                        },
                    },
                },
            ],
        );
        subscribe(registration);

        return registration;
    };

    // Some scenarios of assumption 5 need the state before the registration.
    if (process.env.SPIKE_DEFER_REGISTRATION !== "true") {
        register(JSON.parse(process.env.SPIKE_EXTENSIONS));
    }

    return {
        typescript7Version: typescript7.packageJSON.version,
        serverVersion: new Promise((resolve) =>
            api.onLanguageServerInitialized((sdk) => resolve(sdk.version)),
        ),
        register,
        registerStandInProviders: () =>
            registerStandInProviders(vscode).forEach(subscribe),
        /**
         * Returns `null` instead of an empty response for Yaml files. The plan does this for highlights, so that
         * VS Code's own ones are not lost.
         */
        registerEmptyAsNullMiddleware(methods, onResponse) {
            for (const method of methods) {
                subscribe(
                    api.registerLspMiddleware(method, (response, request) => {
                        const { uri } = request.params.textDocument;
                        onResponse(method, uri, response);

                        return uri.endsWith(".yml") && !response?.length
                            ? null
                            : response;
                    }),
                );
            }
        },
    };
}

module.exports = { activate };
