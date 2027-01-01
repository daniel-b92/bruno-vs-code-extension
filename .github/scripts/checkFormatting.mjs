// Fails if a file in the repository is not formatted with Prettier. All files are checked instead of only the changed
// ones, since updating Prettier or changing its configuration can affect files that were not changed.
//
// The files are determined with Git, so that files that are only excluded locally (e.g. in `.git/info/exclude`) are not
// checked. Prettier's API is used instead of its CLI, since the paths of all files exceed the maximum length of a command
// on Windows.

import { execFileSync } from "node:child_process";
import { lstatSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { check, getFileInfo, resolveConfig } from "prettier";

const repositoryRoot = resolve(import.meta.dirname, "../..");
const ignorePath = [".gitignore", ".prettierignore"].map((file) =>
    resolve(repositoryRoot, file),
);

// Includes untracked files, so that new files are also checked before they are committed.
const files = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    {
        cwd: repositoryRoot,
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
    },
)
    .split("\0")
    // Files that were deleted without staging the deletion are still listed. Symbolic links are skipped.
    .filter((file) =>
        lstatSync(resolve(repositoryRoot, file), {
            throwIfNoEntry: false,
        })?.isFile(),
    );

const problems = [];

for (const file of new Set(files)) {
    const filePath = resolve(repositoryRoot, file);
    const { ignored, inferredParser } = await getFileInfo(filePath, {
        ignorePath,
    });

    // There is no parser for unsupported file types.
    if (ignored || !inferredParser) {
        continue;
    }

    try {
        const options = await resolveConfig(filePath, { editorconfig: true });
        const content = await readFile(filePath, "utf8");

        if (!(await check(content, { ...options, filepath: filePath }))) {
            problems.push(file);
        }
    } catch (error) {
        problems.push(`${file}: ${error.message}`);
    }
}

if (problems.length > 0) {
    console.error(
        [
            ...problems,
            '\nFormatting check failed. Format the listed files with `npx prettier --write <files>`, see the section "Formatting" in CONVENTIONS.md.',
        ].join("\n"),
    );
    process.exit(1);
}

console.log("All files are formatted.");
