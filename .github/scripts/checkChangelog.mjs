// Checks that the entries in `changelog.d/` can be merged into `CHANGELOG.md` on release (see `prepareChangelog.mjs`), and
// that `CHANGELOG.md` has no `[Unreleased]` section. It does not detect entries that were added to the section of a
// released version. It also does not check whether an entry is missing, since that depends on whether the change is
// noticeable for users.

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
