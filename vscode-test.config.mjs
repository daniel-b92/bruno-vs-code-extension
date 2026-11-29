import { defineConfig } from "@vscode/test-cli";

// Config for the e2e tests (`npm run test-e2e`).
export default defineConfig({
    files: "e2e/out/e2e/src/**/*.test.js",
    workspaceFolder: "e2e/fixtures/workspace",
    version: "stable",
    // Built-in extensions (e.g. for Typescript and Yaml) stay enabled.
    launchArgs: ["--disable-extensions", "--disable-telemetry"],
    mocha: { ui: "tdd", timeout: 60_000 },
});
