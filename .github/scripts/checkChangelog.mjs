// Checks that the entries in `changelog.d/` can be merged into `CHANGELOG.md` on release (see `prepareChangelog.mjs`), and
// that no entries were added to `CHANGELOG.md` directly. It does not check whether an entry is missing, since that
// depends on whether the change is noticeable for users.

import { readFileSync } from "node:fs";
import {
    changelogPath,
    findProblems,
    readEntries,
} from "./changelogEntries.mjs";

const problems = findProblems(
    readFileSync(changelogPath, "utf8"),
    readEntries(),
);

if (problems.length > 0) {
    console.error(
        [
            ...problems,
            '\nChangelog check failed. See the section "Changelog" in CONVENTIONS.md for how to add entries.',
        ].join("\n"),
    );
    process.exit(1);
}

console.log("All changelog entries are valid.");
