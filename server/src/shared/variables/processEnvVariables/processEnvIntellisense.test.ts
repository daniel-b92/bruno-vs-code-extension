import { describe, expect, it } from "@jest/globals";
import {
    BrunoRequestFile,
    CollectionFormat,
    Position,
    Range,
} from "@global_shared";
import { getHoverText } from "@global_shared/_testingUtils";
import {
    CURSOR,
    requestCompletions,
    requestHover,
    toTestFile,
} from "../../_testingUtils/languageRequestTestUtils";

const processEnvKeys = ["API_URL", "API_TOKEN", "my-key", "a.b"];

describe.each([CollectionFormat.Bru, CollectionFormat.Yaml])(
    "process env variables in {{...}} of files of the %s format",
    (format) => {
        it.each([`{{process.env.${CURSOR}`, `{{process.env.AP${CURSOR}`])(
            "suggests the keys of the '.env' file for '%s'",
            async (text) => {
                const result = await requestCompletions(
                    format,
                    requestWithUrl(format, `https://x.com/${text}`),
                    [],
                    { processEnvKeys },
                );

                expect(result?.map(({ label }) => label)).toEqual([
                    "process.env.API_URL",
                    "process.env.API_TOKEN",
                    "process.env.my-key",
                    "process.env['a.b']",
                ]);
                expect(result?.[0]).toMatchObject({
                    filterText: "process.env.API_URL",
                    labelDetails: { description: ".env" },
                });
            },
        );

        it("replaces the typed text and closes the braces", async () => {
            const result = await requestCompletions(
                format,
                requestWithUrl(
                    format,
                    `https://x.com/{{process.env.AP${CURSOR}`,
                ),
                [],
                { processEnvKeys },
            );

            expect(
                result?.find(({ label }) => label == "process.env.API_URL")
                    ?.textEdit,
            ).toMatchObject({ newText: "process.env.API_URL}}" });
        });

        it("inserts the bracket notation for keys with a dot, but still matches the dot notation", async () => {
            const result = await requestCompletions(
                format,
                requestWithUrl(
                    format,
                    `https://x.com/{{process.env.a.${CURSOR}`,
                ),
                [],
                { processEnvKeys },
            );

            const item = result?.find(({ label }) => label.includes("a.b"));
            expect(item?.filterText).toBe("process.env.a.b");
            expect(item?.textEdit).toMatchObject({
                newText: "process.env['a.b']}}",
            });
        });

        it("suggests the keys if only 'process.env' was typed", async () => {
            const result = await requestCompletions(
                format,
                requestWithUrl(format, `https://x.com/{{process.env${CURSOR}`),
                [],
                { processEnvKeys },
            );

            expect(result).toHaveLength(processEnvKeys.length);
        });

        it.each(["", "proc", "API"])(
            "does not suggest the keys if '%s' was typed",
            async (typed) => {
                const result = await requestCompletions(
                    format,
                    requestWithUrl(format, `https://x.com/{{${typed}${CURSOR}`),
                    [],
                    { processEnvKeys },
                );

                expect(
                    (result ?? []).filter(({ label }) =>
                        label.startsWith("process.env"),
                    ),
                ).toEqual([]);
            },
        );

        it("suggests nothing if there is no '.env' file", async () => {
            const result = await requestCompletions(
                format,
                requestWithUrl(format, `https://x.com/{{process.env.${CURSOR}`),
            );

            expect(result ?? []).toEqual([]);
        });

        it("shows the key and the relative path of the '.env' file in the hover, but no value", () => {
            const result = requestHover(
                format,
                requestWithUrl(
                    format,
                    `https://x.com/{{process.env.AP${CURSOR}I_URL}}`,
                ),
                [],
                { processEnvKeys },
            );

            const text = getHoverText(result);
            expect(text).toContain("`API_URL`");
            expect(text).toContain("[`.env`](file:///collection/.env)");
        });

        it.each(["process.env['a.b']", 'process.env["a.b"]'])(
            "shows the hover for the bracket notation '%s'",
            (reference) => {
                const result = requestHover(
                    format,
                    requestWithUrl(
                        format,
                        `https://x.com/{{${reference.slice(0, 14)}${CURSOR}${reference.slice(14)}}}`,
                    ),
                    [],
                    { processEnvKeys },
                );

                expect(getHoverText(result)).toContain("`a.b`");
            },
        );

        it("shows no hover for a key that is not defined in the '.env' file", () => {
            const result = requestHover(
                format,
                requestWithUrl(
                    format,
                    `https://x.com/{{process.env.UNK${CURSOR}NOWN}}`,
                ),
                [],
                { processEnvKeys },
            );

            expect(result).toBeUndefined();
        });

        it("shows no hover if there is no '.env' file", () => {
            const result = requestHover(
                format,
                requestWithUrl(
                    format,
                    `https://x.com/{{process.env.AP${CURSOR}I_URL}}`,
                ),
            );

            expect(result).toBeUndefined();
        });
    },
);

describe("process env variables in yaml files", () => {
    it("replaces the typed name inside a quoted value", async () => {
        const result = await requestCompletions(
            CollectionFormat.Yaml,
            requestWithUrl(
                CollectionFormat.Yaml,
                `"{{process.env.AP${CURSOR}"`,
            ),
            [],
            { processEnvKeys },
        );

        expect(
            result?.find(({ label }) => label == "process.env.API_URL")
                ?.textEdit,
        ).toEqual({
            newText: "process.env.API_URL}}",
            range: new Range(new Position(2, 10), new Position(2, 24)),
        });
    });

    it("wraps the value in quotes when '{{' starts an unquoted value", async () => {
        const result = await requestCompletions(
            CollectionFormat.Yaml,
            requestWithUrl(CollectionFormat.Yaml, `{{process.env.AP${CURSOR}`),
            [],
            { processEnvKeys },
        );

        const apiUrl = result?.find(
            ({ label }) => label == "process.env.API_URL",
        );
        expect(apiUrl?.filterText).toBe("{{process.env.API_URL");
        expect(apiUrl?.textEdit).toEqual({
            newText: `"{{process.env.API_URL}}"`,
            range: new Range(new Position(2, 7), new Position(2, 23)),
        });
    });

    it.each([
        [`'{{process.env.a${CURSOR}'`, `process.env["a.b"]}}`],
        [`'{{process.env.a${CURSOR}`, `process.env["a.b"]}}`],
        [`"{{process.env.a${CURSOR}"`, `process.env['a.b']}}`],
        [`{{process.env.a${CURSOR}`, `"{{process.env['a.b']}}"`],
    ])(
        "uses a quote for the bracket notation that does not end the string in %s",
        async (value, expectedNewText) => {
            const result = await requestCompletions(
                CollectionFormat.Yaml,
                requestWithUrl(CollectionFormat.Yaml, value),
                [],
                { processEnvKeys },
            );

            expect(
                result?.find(({ label }) => label == "process.env['a.b']")
                    ?.textEdit?.newText,
            ).toBe(expectedNewText);
        },
    );

    it("keeps the dot notation in the filter text for keys with a dot in a quoted value", async () => {
        const result = await requestCompletions(
            CollectionFormat.Yaml,
            requestWithUrl(CollectionFormat.Yaml, `{{process.env.a.${CURSOR}`),
            [],
            { processEnvKeys },
        );

        expect(result?.map(({ filterText }) => filterText)).toContain(
            "{{process.env.a.b",
        );
    });
});

describe.each([CollectionFormat.Bru, CollectionFormat.Yaml])(
    "bru.getProcessEnv in scripts of files of the %s format",
    (format) => {
        it("suggests the keys of the '.env' file", async () => {
            const result = await requestCompletions(
                format,
                requestWithScript(format, `bru.getProcessEnv("${CURSOR}");`),
                [],
                { processEnvKeys },
            );

            expect(result?.map(({ label }) => label)).toEqual(processEnvKeys);
            expect(result?.[0].labelDetails?.description).toBe(".env");
        });

        it("replaces the typed text", async () => {
            const result = await requestCompletions(
                format,
                requestWithScript(format, `bru.getProcessEnv("AP${CURSOR}");`),
                [],
                { processEnvKeys },
            );

            const item = result?.find(({ label }) => label == "API_URL");
            expect(item?.textEdit).toMatchObject({ newText: "API_URL" });
        });

        it("suggests nothing if there is no '.env' file", async () => {
            const result = await requestCompletions(
                format,
                requestWithScript(format, `bru.getProcessEnv("${CURSOR}");`),
            );

            expect(result ?? []).toEqual([]);
        });

        it("shows the key and the '.env' file in the hover, but no value", () => {
            const result = requestHover(
                format,
                requestWithScript(
                    format,
                    `bru.getProcessEnv("API${CURSOR}_URL");`,
                ),
                [],
                { processEnvKeys },
            );

            expect(getHoverText(result)).toContain("`API_URL`");
            expect(getHoverText(result)).toContain("`.env`");
        });

        it("shows no hover for a key that is not defined in the '.env' file", () => {
            const result = requestHover(
                format,
                requestWithScript(
                    format,
                    `bru.getProcessEnv("UNK${CURSOR}NOWN");`,
                ),
                [],
                { processEnvKeys },
            );

            expect(result).toBeUndefined();
        });

        it("does not suggest the keys for other functions", async () => {
            const result = await requestCompletions(
                format,
                requestWithScript(format, `bru.getEnvVar("${CURSOR}");`),
                [],
                { processEnvKeys },
            );

            expect(result?.map(({ label }) => label) ?? []).toEqual([]);
        });
    },
);

function requestWithUrl(format: CollectionFormat, url: string) {
    return format == CollectionFormat.Bru
        ? toTestFile({
              item: new BrunoRequestFile("/collection/request.bru"),
              content: `get {\n  url: ${url}\n}\n`,
          })
        : toTestFile({
              item: new BrunoRequestFile("/collection/request.yml"),
              content: `http:\n  method: GET\n  url: ${url}\n`,
          });
}

function requestWithScript(format: CollectionFormat, code: string) {
    return format == CollectionFormat.Bru
        ? toTestFile({
              item: new BrunoRequestFile("/collection/request.bru"),
              content: `script:pre-request {\n  ${code}\n}\n`,
          })
        : toTestFile({
              item: new BrunoRequestFile("/collection/request.yml"),
              content: `runtime:\n  scripts:\n    - type: before-request\n      code: |\n        ${code}\n`,
          });
}
