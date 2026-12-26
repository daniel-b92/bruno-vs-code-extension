// Compares the reports of a run on Windows with the ones from Linux: `node harness/compareWithLinux.js`
// Some checks fail on Linux as well (see FINDINGS.md), so only differences are a finding.
"use strict";

const fs = require("fs");
const path = require("path");
const { spikeFolder } = require("./workspace");

const resultsFolder = path.join(spikeFolder, "results");
const runners = ["lsp", "tsc", "vscode"];

function main() {
    const lines = ["# Windows compared to Linux", ""];
    let problems = 0;
    const report = (line) => {
        problems++;
        lines.push(line);
    };

    for (const runner of runners) {
        const linux = new Map(
            readReports(runner, "linux").flatMap(({ results }) =>
                results.map((result) => [result.id, result]),
            ),
        );
        const windowsReports = readReports(runner, "win32");
        const testedIds = new Set();
        let compared = 0;

        lines.push(`## ${runner}`, "");

        for (const { file, environment, results } of windowsReports) {
            lines.push(`- ${file}: ${JSON.stringify(environment)}`);

            for (const { id, checks } of results) {
                testedIds.add(id);
                const expectedChecks = linux.get(id)?.checks;

                if (!expectedChecks) {
                    report(`- **No Linux result** for ${id}`);
                    continue;
                }

                const keyOf = (check) => `[${check.kind}] ${check.description}`;
                const actual = new Map(checks.map((c) => [keyOf(c), c]));
                const expected = new Map(
                    expectedChecks.map((c) => [keyOf(c), c]),
                );

                for (const key of new Set([
                    ...expected.keys(),
                    ...actual.keys(),
                ])) {
                    compared++;
                    const onLinux = statusOf(expected.get(key));
                    const onWindows = statusOf(actual.get(key));

                    if (onLinux !== onWindows) {
                        report(
                            `- **${id}** (${file}): ${key}: ${onLinux} on Linux, ${onWindows} on Windows. ` +
                                `Observed: \`${JSON.stringify(actual.get(key)?.observed)}\``,
                        );
                    }
                }
            }
        }

        // The ones with automatic type acquisition are optional, since the shipped types don't depend on it.
        const missing = [...linux.keys()].filter(
            (id) =>
                /^a[1-3]-/.test(id) &&
                !id.startsWith("a2-ata-") &&
                !testedIds.has(id),
        );

        if (missing.length > 0) {
            report(`- **Not run on Windows:** ${missing.join(", ")}`);
        }

        lines.push(`- ${compared} checks compared`, "");
    }

    lines.push(
        problems === 0
            ? "**No differences.**"
            : `**${problems} differences or missing results.**`,
        "",
    );

    const text = lines.join("\n");
    console.log(text);

    if (process.env.GITHUB_STEP_SUMMARY) {
        fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
    }

    process.exitCode = problems === 0 ? 0 : 1;
}

function readReports(runner, platform) {
    return fs
        .readdirSync(resultsFolder)
        .filter(
            (file) =>
                file.startsWith(`${runner}-`) &&
                file.endsWith(`-${platform}.json`),
        )
        .map((file) => ({
            file,
            ...JSON.parse(
                fs.readFileSync(path.join(resultsFolder, file), "utf8"),
            ),
        }));
}

function statusOf(check) {
    return !check
        ? "missing"
        : check.passed === null
          ? "INFO"
          : check.passed
            ? "PASS"
            : "FAIL";
}

main();
