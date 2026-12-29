// Lists the source files of the TS plugin that changed since its last version bump or that differ from the installed npm package.
// Usage (in the repository root, after `npm run compile-ts-plugin`): node .claude/skills/prepare-release/checkTsPlugin.mjs
// Exits with code 1 if there are any, since the plugin then needs a new version.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";

const packageFolder = "node_modules/@zentryc5t/ts-plugin-for-bruno";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

const readVersion = (folder) =>
    JSON.parse(readFileSync(`${folder}/package.json`, "utf8")).version;

/** Returns the contents of the bundled files from the repository by their path. */
const readBundledSources = (outputFolder) => {
    const { sources, sourcesContent } = JSON.parse(
        readFileSync(`${outputFolder}/index.js.map`, "utf8"),
    );

    return new Map(
        sources
            .map((source, index) => [
                // The paths in the source map are relative to the output folder in the repository, also for the npm package.
                relative(".", resolve("tsPlugin/out", source))
                    .split(sep)
                    .join("/"),
                sourcesContent[index].replaceAll("\r\n", "\n"),
            ])
            .filter(([path]) => /^(tsPlugin\/src|shared)\//.test(path)),
    );
};

const printFiles = (title, files) =>
    console.log([title, ...(files.length > 0 ? files : ["none"])].join("\n- "));

const built = readBundledSources("tsPlugin/out");
const installed = readBundledSources(`${packageFolder}/out`);

const lastBump = git(
    "log",
    "-1",
    "--format=%H",
    "-G",
    '^    "version":',
    "--",
    "tsPlugin/package.json",
);
const changedSinceBump = git(
    "diff",
    "--name-only",
    lastBump,
    "--",
    ...built.keys(),
    "tsPlugin/package.json",
    "tsPlugin/webpack.config.js",
)
    .split("\n")
    .filter((path) => path !== "");

// Files that are only part of one of the bundles are ignored, since the source maps don't list the same files for each build.
const differentFromInstalled = [...built]
    .filter(
        ([path, content]) =>
            installed.has(path) && installed.get(path) !== content,
    )
    .map(([path]) => path);

const repositoryVersion = readVersion("tsPlugin");
const installedVersion = readVersion(packageFolder);

console.log(`Version in tsPlugin/package.json: ${repositoryVersion}`);
console.log(`Installed version: ${installedVersion}`);
console.log(`Last bump: ${git("log", "-1", "--format=%h %s", lastBump)}`);
printFiles("Changed since the last bump:", changedSinceBump);
printFiles("Different from the installed package:", differentFromInstalled);

if (
    repositoryVersion !== installedVersion ||
    changedSinceBump.length > 0 ||
    differentFromInstalled.length > 0
) {
    process.exitCode = 1;
}
