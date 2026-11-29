import { defineConfig } from "@vscode/test-cli";

// With `E2E_HEADLESS=true`, VS Code runs without a window and does not need a display (only supported on Linux).
const headlessArgs =
    process.env.E2E_HEADLESS == "true"
        ? ["--ozone-platform=headless", "--disable-gpu"]
        : [];

// Config for the e2e tests (`npm run test-e2e`).
export default defineConfig({
    files: "e2e/out/e2e/src/**/*.test.js",
    workspaceFolder: "e2e/fixtures/workspace",
    version: "stable",
    // Built-in extensions (e.g. for Typescript and Yaml) stay enabled.
    launchArgs: [
        "--disable-extensions",
        "--disable-telemetry",
        ...headlessArgs,
    ],
    mocha: { ui: "tdd", timeout: 60_000 },
});
