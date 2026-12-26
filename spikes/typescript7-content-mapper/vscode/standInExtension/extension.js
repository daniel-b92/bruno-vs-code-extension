// Plays another extension, e.g. another one for Yaml.
"use strict";

const vscode = require("vscode");
const { registerStandInProviders } = require("./standIns");

function activate(context) {
    return {
        registerStandInProviders: () =>
            context.subscriptions.push(...registerStandInProviders(vscode)),
    };
}

module.exports = { activate };
