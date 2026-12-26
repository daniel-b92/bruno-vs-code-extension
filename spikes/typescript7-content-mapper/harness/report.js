// Writes the results of a run to `results/`, as JSON and as a readable Markdown file.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spikeFolder } = require("./workspace");

function writeReport(name, environment, results) {
    const folder = path.join(spikeFolder, "results");
    const baseName = path.join(folder, `${name}-${process.platform}`);
    fs.mkdirSync(folder, { recursive: true });

    const fullEnvironment = {
        os: `${os.type()} ${os.release()} (${process.platform}-${process.arch})`,
        node: process.version,
        ...environment,
    };

    // Temporary folders differ between runs, so they are replaced for readable diffs.
    const normalize = (text) =>
        text.replace(/bruno-spike-[A-Za-z0-9]{6}/g, "bruno-spike-*");

    fs.writeFileSync(
        `${baseName}.json`,
        normalize(
            JSON.stringify({ environment: fullEnvironment, results }, null, 4),
        ) + "\n",
    );

    const lines = [
        `# Results: ${name} (${process.platform})`,
        "",
        ...Object.entries(fullEnvironment).map(
            ([key, value]) => `- ${key}: ${value}`,
        ),
        "",
    ];
    let failed = 0;

    for (const { id, assumption, title, checks } of results) {
        lines.push(`## ${id} (assumption ${assumption}): ${title}`, "");

        for (const { kind, description, passed, observed } of checks) {
            const status =
                passed === null ? "INFO" : passed ? "PASS" : "**FAIL**";
            failed += passed === false ? 1 : 0;
            lines.push(`- ${status} [${kind}] ${description}`);

            if (passed !== true) {
                lines.push(
                    "",
                    "    ```json",
                    ...JSON.stringify(observed, null, 2)
                        .split("\n")
                        .map((line) => `    ${line}`),
                    "    ```",
                    "",
                );
            }
        }

        lines.push("");
    }

    fs.writeFileSync(`${baseName}.md`, normalize(lines.join("\n")));
    console.log(
        `${results.length} scenarios, ${failed} failed checks. See ${baseName}.md`,
    );
}

module.exports = { writeReport };
