"use strict";

const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
    resolveCliArgsFromVSCodeExecutablePath,
} = require("@vscode/test-electron");

const extensionId = "TypeScriptTeam.native-preview";
const extensionVersion = "1.1.0";

function installTypescript7Extension(vscodeExecutablePath, targetDirectory) {
    const installed = path.join(os.homedir(), ".vscode", "extensions");
    const source =
        process.env.TS7_EXTENSION_PATH ??
        (fs.existsSync(installed)
            ? fs
                  .readdirSync(installed)
                  .filter((name) =>
                      name.startsWith(
                          `${extensionId.toLowerCase()}-${extensionVersion}`,
                      ),
                  )
                  .map((name) => path.join(installed, name))[0]
            : undefined);

    if (source) {
        fs.cpSync(source, path.join(targetDirectory, path.basename(source)), {
            recursive: true,
        });
        return;
    }

    const [cli, ...args] =
        resolveCliArgsFromVSCodeExecutablePath(vscodeExecutablePath);
    // The CLI is a batch file on Windows, which needs a shell. The shell needs quotes for paths with spaces.
    const isWindows = process.platform === "win32";
    const quote = (value) => (isWindows ? `"${value}"` : value);
    const { status } = spawnSync(
        quote(cli),
        [
            ...args,
            `--extensions-dir=${targetDirectory}`,
            "--install-extension",
            `${extensionId}@${extensionVersion}`,
        ].map(quote),
        { stdio: "inherit", shell: isWindows },
    );

    if (status !== 0) {
        throw new Error(`Could not install ${extensionId}`);
    }
}

module.exports = { installTypescript7Extension };
