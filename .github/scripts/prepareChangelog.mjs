// Merges the entries from `changelog.d/` into a new version section at the top of `CHANGELOG.md` and deletes their files.
// Usage: npm run prepare-changelog -- <version>
// See the section "Changelog" in CONVENTIONS.md for the format of the entries.

import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const changelogPath = join(repoRoot, "CHANGELOG.md");
const entriesFolder = join(repoRoot, "changelog.d");

// In the order in which the headings are added to the changelog.
const entryTypes = [
    { suffix: ".feature.md", heading: "### Features" },
    { suffix: ".fix.md", heading: "### Fixes / Maintenance" },
];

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
// Can be added by pull requests that were opened before the entries were moved to separate files.
if (changelog.includes("## [Unreleased]")) {
    exitWithError(
        "CHANGELOG.md has an [Unreleased] section. Move its entries to files in changelog.d/ first.",
    );
}

const entries = readdirSync(entriesFolder)
    .filter((fileName) => fileName !== "README.md")
    .sort()
    .map((fileName) => ({
        fileName,
        type: entryTypes.find(({ suffix }) => fileName.endsWith(suffix)),
        content: readFileSync(join(entriesFolder, fileName), "utf8").trim(),
    }));

if (entries.length === 0) {
    exitWithError("There are no entries in changelog.d/.");
}

const invalidEntries = entries.filter(
    ({ type, content }) =>
        !type ||
        // Each line has to be a bullet or indented (sub-bullets and wrapped lines).
        !content.startsWith("- ") ||
        content.split(/\r?\n/).some((line) => !/^(- |\s+\S)/.test(line)),
);

if (invalidEntries.length > 0) {
    exitWithError(
        [
            "These files in changelog.d/ are invalid. Their names have to end with '.feature.md' or '.fix.md', and they may only contain bullets ('- ...') without blank lines:",
            ...invalidEntries.map(({ fileName }) => `- ${fileName}`),
        ].join("\n"),
    );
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
