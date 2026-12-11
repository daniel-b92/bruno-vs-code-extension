// Merges the entries from `changelog.d/` into a new version section at the top of `CHANGELOG.md` and deletes their files.
// Usage: npm run prepare-changelog -- <version>
// See the section "Changelog" in CONVENTIONS.md for the format of the entries.

import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
    changelogPath,
    entriesFolder,
    entryTypes,
    findProblems,
    readEntries,
} from "./changelogEntries.mjs";

const exitWithError = (message) => {
    console.error(message);
    process.exit(1);
};

const version = process.argv[2];

if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) {
    exitWithError("Usage: npm run prepare-changelog -- <version> (e.g. 2.5.0)");
}

const changelog = readFileSync(changelogPath, "utf8");

if (changelog.includes(`## [${version}]`)) {
    exitWithError(`CHANGELOG.md already has a section for version ${version}.`);
}

const entries = readEntries();

if (entries.length === 0) {
    exitWithError("There are no entries in changelog.d/.");
}

const problems = findProblems(changelog, entries);

if (problems.length > 0) {
    exitWithError(problems.join("\n"));
}

const sections = entryTypes
    .map(({ suffix, heading }) => ({
        heading,
        contents: entries
            .filter(({ type }) => type.suffix === suffix)
            .map(({ content }) => content),
    }))
    .filter(({ contents }) => contents.length > 0)
    .map(({ heading, contents }) => `${heading}\n\n${contents.join("\n")}\n\n`);

// The Swedish locale uses the format YYYY-MM-DD.
const date = new Date().toLocaleDateString("sv-SE");

writeFileSync(
    changelogPath,
    `## [${version}] (${date})\n\n${sections.join("")}${changelog}`,
);
entries.forEach(({ fileName }) => rmSync(join(entriesFolder, fileName)));

console.log(
    `Added ${entries.length} file(s) from changelog.d/ to CHANGELOG.md as version ${version}.`,
);
