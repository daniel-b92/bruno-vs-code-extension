// Fails if a file that was added or changed compared to a base commit is not formatted with Prettier. Other files are
// not checked, so that existing files don't need to be reformatted before they are changed.
//
// Usage: `node .github/scripts/checkFormatting.mjs [base]`, where `base` defaults to `origin/main`. Changes since the
// merge base of `base` and `HEAD` are checked, including uncommitted and untracked files.

import { execFileSync, spawnSync } from "node:child_process";
import { lstatSync } from "node:fs";

const git = (...args) =>
    execFileSync("git", args, {
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
    });

const splitByNullCharacter = (output) =>
    output.split("\0").filter((file) => file !== "");

const base = process.argv[2] ?? "origin/main";
const mergeBase = git("merge-base", base, "HEAD").trim();

const changedFiles = [
    // `--diff-filter=d` excludes deleted files.
    ...splitByNullCharacter(
        git("diff", "--name-only", "--diff-filter=d", "-z", mergeBase),
    ),
    ...splitByNullCharacter(
        git("ls-files", "--others", "--exclude-standard", "-z"),
    ),
    // Prettier fails for explicitly passed symbolic links, and submodules are directories.
].filter((file) => lstatSync(file).isFile());

if (changedFiles.length === 0) {
    console.log("No changed files to check.");
    process.exit(0);
}

// Prettier skips the files that are ignored (see `.gitignore` and `.prettierignore`) or have an unsupported type.
const { status } = spawnSync(
    process.execPath,
    [
        "node_modules/prettier/bin/prettier.cjs",
        "--check",
        "--ignore-unknown",
        "--",
        ...changedFiles,
    ],
    { stdio: "inherit" },
);

if (status !== 0) {
    console.error(
        '\nFormatting check failed. Format the listed files with `npx prettier --write <files>`, see the section "Formatting" in CONVENTIONS.md.',
    );
    process.exit(1);
}
