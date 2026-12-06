import { describe, expect, it } from "@jest/globals";
import { BrunoRequestFile, CollectionFormat } from "@global_shared";
import {
    createBrunoWorkspace,
    getHoverText,
} from "@global_shared/_testingUtils";
import {
    CURSOR,
    RequestOptions,
    requestCompletions,
    requestHover,
    toTestFile,
} from "../_testingUtils/languageRequestTestUtils";

const brunoWorkspace = createBrunoWorkspace({
    name: "My workspace",
    globalEnvironments: [
        {
            name: "dev",
            variables: [
                { key: "globalToken", value: "dev-global" },
                { key: "apiKey", value: "never-stored", secret: true },
            ],
        },
        {
            name: "prod",
            variables: [{ key: "globalToken", value: "prod-global" }],
        },
    ],
    processEnvKeys: ["WORKSPACE_KEY", "SHARED_KEY"],
});
const options: RequestOptions = {
    brunoWorkspace,
    processEnvKeys: ["COLLECTION_KEY", "SHARED_KEY"],
};
describe.each([CollectionFormat.Bru, CollectionFormat.Yaml])(
    "global environment variables in {{...}} of files of the %s format",
    (format) => {
        it("suggests the variables with the global label and without a value", async () => {
            const result = await requestCompletions(
                format,
                requestWithUrl(format, `https://x.com/{{${CURSOR}`),
                [],
                options,
            );

            const items = (result ?? []).filter(({ label }) =>
                ["globalToken", "apiKey"].includes(label),
            );
            expect(
                items.map(({ label, labelDetails }) => [
                    label,
                    labelDetails?.description,
                ]),
            ).toEqual([
                ["globalToken", "Global env (2 environments)"],
                ["apiKey", "Global env 'dev' (secret)"],
            ]);
            expect(JSON.stringify(result)).not.toContain("never-stored");
        });

        it("suggests no global variables for a collection without Bruno workspace", async () => {
            const result = await requestCompletions(
                format,
                requestWithUrl(format, `https://x.com/{{${CURSOR}`),
            );

            expect(
                (result ?? []).filter(({ label }) => label == "globalToken"),
            ).toEqual([]);
        });

        it("sorts the global variables after the other variables", async () => {
            const result = await requestCompletions(
                format,
                requestWithUrl(format, `https://x.com/{{${CURSOR}`),
                [],
                options,
            );

            expect(
                result?.find(({ label }) => label == "globalToken"),
            ).toMatchObject({
                sortText: expect.stringMatching(/^d_/),
            });
        });

        it("shows the definitions of all global environments in the hover, in a separate section", () => {
            const result = requestHover(
                format,
                requestWithUrl(
                    format,
                    `https://x.com/{{global${CURSOR}Token}}`,
                ),
                [],
                options,
            );

            const text = getHoverText(result);
            expect(text).toContain(
                "**Global environment variable definitions:**",
            );
            expect(text).toContain("| value | environment |");
            expect(text).toContain("`dev-global`");
            expect(text).toContain("`prod-global`");
            expect(text).not.toContain("configured");
        });

        it("shows secret variables as secret in the hover, without value", () => {
            const result = requestHover(
                format,
                requestWithUrl(format, `https://x.com/{{api${CURSOR}Key}}`),
                [],
                options,
            );

            const text = getHoverText(result);
            expect(text).toContain("_secret_");
            expect(text).not.toContain("never-stored");
        });

        it("shows no hover for a global variable if the collection has no Bruno workspace", () => {
            const result = requestHover(
                format,
                requestWithUrl(
                    format,
                    `https://x.com/{{global${CURSOR}Token}}`,
                ),
            );

            expect(result).toBeUndefined();
        });
    },
);

describe.each([CollectionFormat.Bru, CollectionFormat.Yaml])(
    "bru.*GlobalEnvVar in scripts of files of the %s format",
    (format) => {
        it.each(["getGlobalEnvVar", "hasGlobalEnvVar"])(
            "suggests the global variables for %s",
            async (functionName) => {
                const result = await requestCompletions(
                    format,
                    requestWithScript(
                        format,
                        `bru.${functionName}("${CURSOR}");`,
                    ),
                    [],
                    options,
                );

                expect(result?.map(({ label }) => label)).toEqual([
                    "globalToken",
                    "apiKey",
                ]);
                expect(result?.[0].labelDetails?.description).toBe(
                    "Global env (2 environments)",
                );
            },
        );

        it("warns that 'bru.setGlobalEnvVar' overwrites a persistent global variable", async () => {
            const result = await requestCompletions(
                format,
                requestWithScript(
                    format,
                    `bru.setGlobalEnvVar("${CURSOR}", "x");`,
                ),
                [],
                options,
            );

            expect(result?.[0].labelDetails?.description).toContain(
                "⚠ Global env",
            );
            expect(result?.[0].detail).toContain(
                "Will overwrite persistent global environment variable",
            );
        });

        it("warns that 'bru.deleteGlobalEnvVar' deletes the variable in the active global environment", async () => {
            const result = await requestCompletions(
                format,
                requestWithScript(
                    format,
                    `bru.deleteGlobalEnvVar("${CURSOR}");`,
                ),
                [],
                options,
            );

            expect(result?.[0].labelDetails?.description).toContain(
                "⚠ Delete Global env",
            );
            expect(result?.[0].detail).toContain("Will delete");
        });

        it.each(["getGlobalEnvVar", "hasGlobalEnvVar", "deleteGlobalEnvVar"])(
            "shows the definitions in the hover for %s",
            (functionName) => {
                const result = requestHover(
                    format,
                    requestWithScript(
                        format,
                        `bru.${functionName}("global${CURSOR}Token");`,
                    ),
                    [],
                    options,
                );

                expect(getHoverText(result)).toContain("`dev-global`");
                expect(getHoverText(result)).toContain("`prod-global`");
            },
        );

        it("suggests nothing without Bruno workspace", async () => {
            const result = await requestCompletions(
                format,
                requestWithScript(format, `bru.getGlobalEnvVar("${CURSOR}");`),
            );

            expect(result ?? []).toEqual([]);
        });

        it("does not suggest the global variables for 'bru.getEnvVar'", async () => {
            const result = await requestCompletions(
                format,
                requestWithScript(format, `bru.getEnvVar("${CURSOR}");`),
                [],
                options,
            );

            expect(result?.map(({ label }) => label) ?? []).toEqual([]);
        });
    },
);

describe.each([CollectionFormat.Bru, CollectionFormat.Yaml])(
    "the .env file of the Bruno workspace in files of the %s format",
    (format) => {
        it("suggests the keys of both '.env' files for '{{process.env.', collection keys first", async () => {
            const result = await requestCompletions(
                format,
                requestWithUrl(format, `https://x.com/{{process.env.${CURSOR}`),
                [],
                options,
            );

            expect(
                result?.map(({ label, labelDetails }) => [
                    label,
                    labelDetails?.description,
                ]),
            ).toEqual([
                ["process.env.COLLECTION_KEY", ".env"],
                ["process.env.SHARED_KEY", ".env (collection, workspace)"],
                ["process.env.WORKSPACE_KEY", "workspace .env"],
            ]);
        });

        it("suggests the keys of the workspace '.env' file if the collection has none", async () => {
            const result = await requestCompletions(
                format,
                requestWithUrl(format, `https://x.com/{{process.env.${CURSOR}`),
                [],
                { brunoWorkspace },
            );

            expect(result?.map(({ label }) => label)).toEqual([
                "process.env.WORKSPACE_KEY",
                "process.env.SHARED_KEY",
            ]);
        });

        it("suggests the keys of both '.env' files for 'bru.getProcessEnv'", async () => {
            const result = await requestCompletions(
                format,
                requestWithScript(format, `bru.getProcessEnv("${CURSOR}");`),
                [],
                options,
            );

            expect(result?.map(({ label }) => label)).toEqual([
                "COLLECTION_KEY",
                "SHARED_KEY",
                "WORKSPACE_KEY",
            ]);
        });

        it("lists both files in the hover for a key in both of them, collection first, but no value", () => {
            const result = requestHover(
                format,
                requestWithUrl(
                    format,
                    `https://x.com/{{process.env.SHARED${CURSOR}_KEY}}`,
                ),
                [],
                options,
            );

            const text = getHoverText(result);
            expect(text).toContain("file:///collection/.env");
            expect(text).toContain("file:///workspace/.env");
            expect(text.indexOf("file:///collection/.env")).toBeLessThan(
                text.indexOf("file:///workspace/.env"),
            );
            // The name of the workspace is not relevant for a single collection.
            expect(text).toContain("(workspace)");
            expect(text).not.toContain("My workspace");
        });

        it("shows the workspace '.env' file in the hover of 'bru.getProcessEnv'", () => {
            const result = requestHover(
                format,
                requestWithScript(
                    format,
                    `bru.getProcessEnv("WORKSPACE${CURSOR}_KEY");`,
                ),
                [],
                options,
            );

            expect(getHoverText(result)).toContain("file:///workspace/.env");
        });

        it("shows no hover for a key that is not defined in any file", () => {
            const result = requestHover(
                format,
                requestWithUrl(
                    format,
                    `https://x.com/{{process.env.UN${CURSOR}KNOWN}}`,
                ),
                [],
                options,
            );

            expect(result).toBeUndefined();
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
