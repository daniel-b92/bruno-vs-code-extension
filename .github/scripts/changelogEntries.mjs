import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export const changelogPath = join(repoRoot, "CHANGELOG.md");
export const entriesFolder = join(repoRoot, "changelog.d");

/** In the order in which the headings are added to the changelog. */
export const entryTypes = [
    { suffix: ".feature.md", heading: "### Features" },
    { suffix: ".fix.md", heading: "### Fixes / Maintenance" },
];

/** Returns the entries from `changelog.d/`, sorted by file name. The type is undefined for unknown suffixes. */
export const readEntries = () =>
    readdirSync(entriesFolder, { withFileTypes: true })
        .filter(({ name }) => name !== "README.md")
        .map((item) => ({
            fileName: item.name,
            type: entryTypes.find(({ suffix }) => item.name.endsWith(suffix)),
            content: item.isFile()
                ? readFileSync(join(entriesFolder, item.name), "utf8").trim()
                : "",
        }))
        .sort((a, b) => (a.fileName < b.fileName ? -1 : 1));

/** Returns a message for each problem that prevents the entries from being merged into the changelog. */
export const findProblems = (changelog, entries) => [
    ...(/^## \[Unreleased\]/im.test(changelog)
        ? [
              "CHANGELOG.md has an [Unreleased] section. Move its entries to files in changelog.d/.",
          ]
        : []),
    ...entries.flatMap(({ fileName, type, content }) => [
        ...(type
            ? []
            : [
                  `changelog.d/${fileName}: the file name has to end with ${entryTypes.map(({ suffix }) => `'${suffix}'`).join(" or ")}.`,
              ]),
        ...(isBulletList(content)
            ? []
            : [
                  `changelog.d/${fileName}: the file may only contain bullets ('- ...'), without headings or blank lines.`,
              ]),
    ]),
];

/** Each line has to be a bullet or indented (sub-bullets and wrapped lines). */
const isBulletList = (content) =>
    content.startsWith("- ") &&
    content.split(/\r?\n/).every((line) => /^(- |\s+\S)/.test(line));
