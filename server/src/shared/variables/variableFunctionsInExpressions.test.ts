import { describe, expect, it } from "@jest/globals";
import { join } from "path";
import {
    BrunoCollectionSettingsFile,
    BrunoFolderSettingsFile,
    BrunoRequestFile,
    CollectionDirectory,
    CollectionFormat,
} from "@global_shared";
import {
    absolutePath,
    createBrunoWorkspace,
    createEnvironmentFile,
    getHoverText,
} from "@global_shared/_testingUtils";
import {
    CURSOR,
    requestCompletions,
    requestHover,
    RequestOptions,
    TestFile,
    toTestFile,
} from "../_testingUtils/languageRequestTestUtils";

/** Assertions and the expressions of post-response vars are evaluated by Bruno as JavaScript, in which `bru` is available. */
describe.each([CollectionFormat.Bru, CollectionFormat.Yaml])(
    "variable functions in expressions of %s files",
    (format) => {
        const sectionNames =
            format == CollectionFormat.Bru
                ? {
                      assertion: "assert",
                      postResponseVar: "vars:post-response",
                      tests: "tests",
                  }
                : {
                      assertion: "runtime.assertions",
                      postResponseVar: "runtime.actions",
                      tests: "scripts[0]:tests",
                  };

        describe.each([
            ["an assertion", (code: string) => ({ assertion: code })],
            [
                "a post-response var",
                (code: string) => ({ postResponseValue: code }),
            ],
        ])("in %s", (_description, inExpression) => {
            it.each([
                'bru.getVar("to§ken")',
                'bru.getEnvVar("ho§st")',
                'bru.getGlobalEnvVar("ba§se")',
                'bru.getProcessEnv("SEC§RET")',
                'bru.getFolderVar("ten§ant")',
                'bru.getCollectionVar("reg§ion")',
                'bru.getOauth2CredentialVar("$oauth2.my-token.acc§ess_token")',
            ])("shows the same hover as in a script for %s", (call) => {
                const hover = hoverInCollection(format, inExpression(call));

                expect(hover).toBeDefined();
                expect(hover).toEqual(
                    hoverInCollection(format, { postResponseScript: call }),
                );
            });

            it.each([
                'bru.getEnvVar("ho§st")',
                'bru.getVar("$gu§id")',
                'bru.getProcessEnv("UNKN§OWN")',
                'bru.getOauth2CredentialVar("$oauth2.nope.acc§ess_token")',
            ])(
                "shows the same hover as in a script for %s without configured environment",
                (call) => {
                    const options = { configuredEnvironmentName: undefined };

                    expect(
                        hoverInCollection(format, inExpression(call), options),
                    ).toEqual(
                        hoverInCollection(
                            format,
                            { postResponseScript: call },
                            options,
                        ),
                    );
                },
            );

            it.each([
                'bru.getEnvVar("§")',
                'bru.getGlobalEnvVar("§")',
                'bru.getProcessEnv("§")',
                'bru.getFolderVar("ten§")',
                'bru.getCollectionVar("§")',
                'bru.getVar("§")',
                'bru.getOauth2CredentialVar("$oauth2.§")',
            ])(
                "offers the same completions as in a script for %s",
                async (call) => {
                    const labels = await completeInCollection(
                        format,
                        inExpression(call),
                    );

                    expect(labels).not.toEqual([]);
                    expect(labels).toEqual(
                        await completeInCollection(format, {
                            postResponseScript: call,
                        }),
                    );
                },
            );

            it("offers only the request variables for 'bru.getRequestVar'", async () => {
                const labels = await completeInCollection(format, {
                    preRequestVar: "userId",
                    ...inExpression(`bru.getRequestVar("${CURSOR}")`),
                });

                expect(labels).toEqual(["userId"]);
            });

            it("lists the definition in the hover for a request variable", () => {
                const hover = hoverInCollection(format, {
                    preRequestVar: "userId",
                    ...inExpression(`bru.getRequestVar("user${CURSOR}Id")`),
                });

                expect(getHoverText(hover)).toContain(
                    format == CollectionFormat.Bru
                        ? "vars:pre-request"
                        : "runtime.variables",
                );
            });

            it("does not list writes of later sections in the hover", () => {
                const hover = hoverInCollection(format, {
                    tests: 'bru.setVar("late", 1);',
                    ...inExpression(`bru.getVar("la${CURSOR}te")`),
                });

                expect(hover).toBeUndefined();
            });

            it("lists the reads in later sections and other requests for 'bru.setVar'", () => {
                const hover = requestHover(
                    format,
                    toRequest(format, {
                        tests: 'bru.getVar("token");',
                        ...inExpression(`bru.setVar("to${CURSOR}ken", 1)`),
                    }),
                    [
                        toRequest(
                            format,
                            { preRequestScript: 'bru.getVar("token");' },
                            absolutePath("collection/next"),
                            2,
                        ),
                    ],
                );

                expect(getHoverText(hover)).toContain(sectionNames.tests);
                expect(getHoverText(hover)).toContain("next");
            });
        });

        it("lists the reads in assertions in the hover for a post-response var", () => {
            const source = toRequest(format, {
                postResponseVar: `to${CURSOR}ken`,
                assertion: 'bru.getVar("token")',
            });

            expect(getHoverText(requestHover(format, source))).toContain(
                sectionNames.assertion,
            );
        });

        it("lists the reads in assertions and post-response vars in the hover for a pre-request var", () => {
            const source = toRequest(format, {
                preRequestVar: `user${CURSOR}Id`,
                assertion: 'bru.getRequestVar("userId")',
                postResponseValue: 'bru.getRequestVar("userId")',
            });

            const hoverText = getHoverText(requestHover(format, source));

            expect(hoverText).toContain(sectionNames.assertion);
            expect(hoverText).toContain(sectionNames.postResponseVar);
        });

        it("does not list reads by name in assertions in the hover for a pre-request var", () => {
            const source = toRequest(format, {
                preRequestVar: `user${CURSOR}Id`,
                assertion: 'res.body.id + "{{userId}}"',
            });

            expect(requestHover(format, source)).toBeUndefined();
        });

        describe.each(["folder", "collection"] as const)(
            "defined in %s settings",
            (level) => {
                const functionName =
                    level == "folder" ? "getFolderVar" : "getCollectionVar";

                it.each([
                    ["an assertion", "assertion"],
                    ["a post-response var", "postResponseValue"],
                ])(
                    "lists the reads in %s of descendant requests",
                    (_description, part) => {
                        const { settings, directory, childPath } = toSettings(
                            format,
                            level,
                            { preRequestVar: `ten${CURSOR}ant` },
                        );
                        const child = toRequest(
                            format,
                            { [part]: `bru.${functionName}("tenant")` },
                            childPath,
                        );

                        const hover = requestHover(format, settings, [
                            directory,
                            child,
                        ]);

                        expect(getHoverText(hover)).toContain("child");
                    },
                );

                it("does not list reads by name in assertions of descendant requests", () => {
                    const { settings, directory, childPath } = toSettings(
                        format,
                        level,
                        { preRequestVar: `ten${CURSOR}ant` },
                    );
                    const child = toRequest(
                        format,
                        { assertion: 'res.body.id + "{{tenant}}"' },
                        childPath,
                    );

                    expect(
                        requestHover(format, settings, [directory, child]),
                    ).toBeUndefined();
                });

                it("supports completions and hovers in post-response vars of the settings file", async () => {
                    const { settings, directory } = toSettings(format, level, {
                        preRequestVar: "tenant",
                        postResponseValue: `bru.${functionName}("ten${CURSOR}ant")`,
                    });

                    const completions = await requestCompletions(
                        format,
                        settings,
                        [directory],
                    );
                    const hover = requestHover(format, settings, [directory]);

                    expect(completions?.map(({ label }) => label)).toEqual([
                        "tenant",
                    ]);
                    expect(hover).toBeDefined();
                });
            },
        );

        it.each(["re§s.status", 're§s.body + bru.getVar("token")'])(
            "still offers the assertion completions outside of variable functions (%s)",
            async (expression) => {
                const labels = await completeInCollection(format, {
                    assertion: expression,
                });

                expect(labels).toContain("res.status");
            },
        );

        it("offers only variables in a variable function of an assertion that has no operator yet", async () => {
            const source = toTestFile({
                item: new BrunoRequestFile(
                    absolutePath(
                        `collection/request.${format == CollectionFormat.Bru ? "bru" : "yml"}`,
                    ),
                    1,
                ),
                content:
                    format == CollectionFormat.Bru
                        ? `vars:pre-request {\n  userId: 42\n}\n\nassert {\n  bru.getRequestVar("${CURSOR}")\n}\n`
                        : `runtime:\n  variables:\n    - name: userId\n      value: "42"\n  assertions:\n    - expression: bru.getRequestVar("${CURSOR}")\n`,
            });

            const completions = await requestCompletions(format, source);

            expect(completions?.map(({ label }) => label)).toEqual(["userId"]);
        });

        it("offers nothing outside of variable functions in a post-response var", async () => {
            const labels = await completeInCollection(format, {
                postResponseValue: 'bru.getVar("token") + res.bo§dy',
            });

            expect(labels).toEqual([]);
        });

        it("still offers variables for '{{' in the value of an assertion", async () => {
            const labels = await completeInCollection(format, {
                assertion: "res.body.host",
                assertionValue: "{{§}}",
            });

            expect(labels).toContain("host");
        });
    },
);

/** Bruno runs the post-response script before evaluating the assertions and running the tests. */
describe.each([CollectionFormat.Bru, CollectionFormat.Yaml])(
    "variables that are set in a post-response script of %s files",
    (format) => {
        it.each(["tests", "assertion"] as const)(
            "lists the reads later in the same file in the hover (%s)",
            (part) => {
                const source = toRequest(format, {
                    postResponseScript: `bru.setVar("to${CURSOR}ken", 1);`,
                    [part]: 'bru.getVar("token")',
                });

                expect(getHoverText(requestHover(format, source))).toContain(
                    "Dynamic references",
                );
            },
        );
    },
);

describe("completions for the name of a 'set-variable' action", () => {
    it("offers variables that are only set via 'bru.setVar' in the expression of another action", async () => {
        const request = toTestFile({
            item: new BrunoRequestFile(
                absolutePath("collection/request.yml"),
                1,
            ),
            content: `runtime:
  actions:
    - type: set-variable
      phase: after-response
      selector:
        expression: bru.setVar("token", 1)
      variable:
        name: first
    - type: set-variable
      phase: after-response
      variable:
        name: ${CURSOR}
`,
        });
        const reader = toRequest(
            CollectionFormat.Yaml,
            { preRequestScript: 'bru.getVar("token");' },
            absolutePath("collection/reader"),
            2,
        );

        const result = await requestCompletions(
            CollectionFormat.Yaml,
            request,
            [reader],
        );

        expect(result?.map(({ label }) => label.trim())).toContain("token");
    });
});

interface FileParts {
    preRequestVar?: string;
    postResponseVar?: string;
    postResponseValue?: string;
    preRequestScript?: string;
    postResponseScript?: string;
    tests?: string;
    assertion?: string;
    assertionValue?: string;
    oAuth2TokenId?: string;
}

/** Requests the hover in a request with the given parts, in a collection with variables of all kinds. */
function hoverInCollection(
    format: CollectionFormat,
    parts: FileParts,
    options?: RequestOptions,
) {
    return requestInCollection(format, parts, options, requestHover);
}

async function completeInCollection(
    format: CollectionFormat,
    parts: FileParts,
) {
    const completions = await requestInCollection(
        format,
        parts,
        undefined,
        requestCompletions,
    );

    return completions?.map(({ label }) => label.trim()) ?? [];
}

function requestInCollection<T>(
    format: CollectionFormat,
    parts: FileParts,
    options: RequestOptions | undefined,
    request: (
        format: CollectionFormat,
        source: TestFile,
        otherFiles: TestFile[],
        options: RequestOptions,
    ) => T,
) {
    const source = toRequest(
        format,
        { oAuth2TokenId: "my-token", ...parts },
        absolutePath("collection/folder/child"),
    );
    const collectionSettings = toSettings(format, "collection", {
        preRequestVar: "region",
    });
    const folderSettings = toSettings(format, "folder", {
        preRequestVar: "tenant",
    });
    const environment = {
        item: createEnvironmentFile(
            { name: "dev", variables: [{ key: "host", value: "localhost" }] },
            format,
        ),
        content: "",
    };
    const writer = toRequest(
        format,
        { preRequestScript: 'bru.setVar("token", 1);' },
        absolutePath("collection/writer"),
        0,
    );

    return request(
        format,
        source,
        [
            collectionSettings.settings,
            collectionSettings.directory,
            folderSettings.settings,
            folderSettings.directory,
            environment,
            writer,
        ],
        {
            processEnvKeys: ["SECRET"],
            brunoWorkspace: createBrunoWorkspace({
                globalEnvironments: [
                    { name: "global", variables: [{ key: "base" }] },
                ],
            }),
            configuredEnvironmentName: "dev",
            ...options,
        },
    );
}

/** @param path The path without file extension. */
function toRequest(
    format: CollectionFormat,
    parts: FileParts,
    path = absolutePath("collection/request"),
    sequence = 1,
) {
    const isBru = format == CollectionFormat.Bru;

    return toTestFile({
        item: new BrunoRequestFile(
            `${path}${isBru ? ".bru" : ".yml"}`,
            sequence,
        ),
        content: isBru ? toBruContent(parts) : toYamlContent(parts, "runtime"),
    });
}

function toSettings(
    format: CollectionFormat,
    level: "folder" | "collection",
    parts: FileParts,
) {
    const isBru = format == CollectionFormat.Bru;
    const extension = isBru ? ".bru" : ".yml";
    const isFolder = level == "folder";
    const directoryPath = isFolder
        ? absolutePath("collection/folder")
        : absolutePath("collection");
    const fileName = isFolder
        ? "folder"
        : isBru
          ? "collection"
          : "opencollection";
    const settingsPath = join(directoryPath, `${fileName}${extension}`);
    const content = isBru
        ? toBruContent(parts)
        : toYamlContent(parts, "request");
    const settings = toTestFile({
        item: isFolder
            ? new BrunoFolderSettingsFile(settingsPath)
            : new BrunoCollectionSettingsFile(settingsPath),
        content,
    });

    return {
        settings,
        /** The additional data of the settings are stored in the directory (the root directory for the collection settings). */
        directory: {
            item: new CollectionDirectory(directoryPath, settingsPath, 1),
            content: settings.content,
        } as TestFile,
        childPath: join(directoryPath, "child"),
    };
}

function toBruContent({
    preRequestVar,
    postResponseVar = "result",
    postResponseValue,
    preRequestScript,
    postResponseScript,
    tests,
    assertion,
    assertionValue = "eq 1",
    oAuth2TokenId,
}: FileParts) {
    const hasPostResponseVar =
        postResponseValue !== undefined || postResponseVar != "result";

    return [
        oAuth2TokenId &&
            `auth:oauth2 {\n  grant_type: client_credentials\n  credentials_id: ${oAuth2TokenId}\n}`,
        preRequestVar && `vars:pre-request {\n  ${preRequestVar}: 42\n}`,
        hasPostResponseVar &&
            `vars:post-response {\n  ${postResponseVar}: ${postResponseValue ?? "res.body"}\n}`,
        preRequestScript && `script:pre-request {\n  ${preRequestScript}\n}`,
        postResponseScript &&
            `script:post-response {\n  ${postResponseScript}\n}`,
        assertion !== undefined &&
            `assert {\n  ${assertion}: ${assertionValue}\n}`,
        tests && `tests {\n  ${tests}\n}`,
    ]
        .filter(Boolean)
        .join("\n\n")
        .concat("\n");
}

/** @param rootKey The key of the variables, actions and scripts, which differs between requests and settings files. */
function toYamlContent(
    {
        preRequestVar,
        postResponseVar = "result",
        postResponseValue,
        preRequestScript,
        postResponseScript,
        tests,
        assertion,
        assertionValue = '"1"',
        oAuth2TokenId,
    }: FileParts,
    rootKey: "runtime" | "request",
) {
    const hasPostResponseVar =
        postResponseValue !== undefined || postResponseVar != "result";
    const toScript = (type: string, code: string | undefined) =>
        code && `    - type: ${type}\n      code: |\n        ${code}\n`;
    const scripts = [
        toScript("before-request", preRequestScript),
        toScript("after-response", postResponseScript),
        toScript("tests", tests),
    ]
        .filter(Boolean)
        .join("");
    const auth =
        oAuth2TokenId &&
        `  auth:\n    type: oauth2\n    flow: client_credentials\n    tokenConfig:\n      id: ${oAuth2TokenId}\n`;
    const sections = [
        preRequestVar &&
            `  variables:\n    - name: ${preRequestVar}\n      value: "42"\n`,
        hasPostResponseVar &&
            `  actions:\n    - type: set-variable\n      phase: after-response\n      selector:\n        expression: ${postResponseValue ?? "res.body"}\n        method: jsonq\n      variable:\n        name: ${postResponseVar}\n        scope: runtime\n`,
        scripts && `  scripts:\n${scripts}`,
        assertion !== undefined &&
            `  assertions:\n    - expression: ${assertion}\n      operator: eq\n      value: ${assertionValue.startsWith("{") ? `"${assertionValue}"` : assertionValue}\n`,
    ].filter(Boolean);

    const content =
        sections.length > 0 ? `${rootKey}:\n${sections.join("")}` : "";

    // In requests, the auth is part of the `http` section.
    if (!auth) {
        return content;
    }
    return rootKey == "runtime"
        ? `http:\n${auth}${content}`
        : `request:\n${auth}${sections.join("")}`;
}
