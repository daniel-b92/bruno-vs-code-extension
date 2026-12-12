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
    createBrunoWorkspace,
    createEnvironmentFile,
    getHoverText,
    absolutePath,
} from "@global_shared/_testingUtils";
import {
    CURSOR,
    requestCompletions,
    requestHover,
    RequestOptions,
    TestFile,
    toTestFile,
} from "../_testingUtils/languageRequestTestUtils";

type Variables = (string | { disabled: string })[];

describe.each([
    [CollectionFormat.Bru, "bru", "collection.bru", "folder.bru"],
    [CollectionFormat.Yaml, "yml", "opencollection.yml", "folder.yml"],
])(
    "request, folder and collection variables in {{...}} of %s collections",
    (format, extension, collectionFileName, folderFileName) => {
        const outerPath = absolutePath("collection/outer");
        const innerPath = absolutePath("collection/outer/inner");
        const requestPath = join(innerPath, `request.${extension}`);
        // Relative paths from the request, as they are shown to the user.
        const outerFolderSettings = join("..", folderFileName);
        const collectionSettingsFromRequest = join(
            "..",
            "..",
            collectionFileName,
        );
        const [requestVarsSection, settingsVarsSection] =
            format == CollectionFormat.Bru
                ? ["vars:pre-request", "vars:pre-request"]
                : ["runtime.variables", "request.variables"];
        const brunoWorkspace = createBrunoWorkspace({
            globalEnvironments: [
                {
                    name: "global",
                    variables: [{ key: "name", value: "from-global" }],
                },
            ],
        });

        const ancestors = () => [
            directory(absolutePath("collection"), collectionFileName, [
                "fromCollection",
                "shared",
                { disabled: "disabledInCollection" },
            ]),
            directory(outerPath, folderFileName, [
                "fromOuter",
                "inFolders",
                "shared",
            ]),
            directory(innerPath, folderFileName, [
                "fromInner",
                "inFolders",
                { disabled: "fromOuter" },
            ]),
        ];

        describe("completions", () => {
            it("offers the variables of the request, its folders and the collection with their level", async () => {
                const result = await completionsInUrl(
                    ["fromRequest", { disabled: "disabledInRequest" }],
                    ancestors(),
                );

                expect(getDescriptions(result)).toEqual({
                    fromRequest: "request variable",
                    fromInner: `folder variable · ${folderFileName}`,
                    inFolders: `folder variable · ${folderFileName}`,
                    // The disabled variable of the nearer folder does not hide it.
                    fromOuter: `folder variable · ${outerFolderSettings}`,
                    shared: `folder variable · ${outerFolderSettings}`,
                    fromCollection: `collection variable · ${collectionSettingsFromRequest}`,
                });
            });

            it("offers a single item per name, which lists the overridden definitions", async () => {
                const result = await completionsInUrl(["shared"], ancestors());

                const items = result?.filter(({ label }) => label == "shared");
                expect(items).toHaveLength(1);
                expect(items?.[0].labelDetails?.description).toBe(
                    "request variable",
                );
                expect(items?.[0].detail).toBe(
                    `Overrides the folder variable in ${outerFolderSettings} and the collection variable in ${collectionSettingsFromRequest}.`,
                );
            });

            it.each([
                [
                    "header",
                    `get {\n  url: x\n}\n\nheaders {\n  a: {{${CURSOR}\n}\n`,
                    `http:\n  method: GET\n  url: x\n  headers:\n    - name: a\n      value: "{{${CURSOR}"\n`,
                ],
                [
                    "body",
                    `body:json {\n  {"a": "{{${CURSOR}"}\n}\n`,
                    `http:\n  method: GET\n  url: x\n  body:\n    type: json\n    data: |\n      {"a": "{{${CURSOR}"}\n`,
                ],
            ])("offers them in a %s", async (_, bruContent, yamlContent) => {
                const result = await requestCompletions(
                    format,
                    toTestFile({
                        item: new BrunoRequestFile(requestPath),
                        content:
                            format == CollectionFormat.Bru
                                ? bruContent
                                : yamlContent,
                    }),
                    ancestors(),
                );

                expect(Object.keys(getDescriptions(result))).toContain(
                    "fromCollection",
                );
            });

            it.each([
                ["without closing braces", `{{${CURSOR}`],
                ["with closing braces", `{{${CURSOR}}}`],
                ["with surrounding text", `https://{{${CURSOR}}}/api`],
            ])(
                "offers them in the value of a pre-request variable (%s)",
                async (_, value) => {
                    const result = await requestCompletions(
                        format,
                        requestWithPreRequestVariable("url", value),
                        ancestors(),
                    );

                    expect(getDescriptions(result)).toMatchObject({
                        fromInner: `folder variable · ${folderFileName}`,
                        fromCollection: `collection variable · ${collectionSettingsFromRequest}`,
                    });
                },
            );

            it.each([
                ["an enabled", false],
                ["a disabled", true],
            ])(
                "does not offer them in the name of %s pre-request variable",
                async (_, disabled) => {
                    const result = await requestCompletions(
                        format,
                        requestWithPreRequestVariable(
                            `{{${CURSOR}`,
                            "value",
                            disabled,
                        ),
                        ancestors(),
                    );

                    expect(getDescriptions(result)).toEqual({});
                },
            );

            it("offers them in the value of a disabled pre-request variable", async () => {
                const result = await requestCompletions(
                    format,
                    requestWithPreRequestVariable("url", `{{${CURSOR}`, true),
                    ancestors(),
                );

                expect(Object.keys(getDescriptions(result))).toContain(
                    "fromCollection",
                );
            });

            it.each([
                ["an enabled", false],
                ["a disabled", true],
            ])(
                "does not offer %s pre-request variable in its own value, even if it is defined elsewhere",
                async (_, disabled) => {
                    const result = await requestCompletions(
                        format,
                        requestWithPreRequestVariable(
                            "shared",
                            `{{${CURSOR}`,
                            disabled,
                        ),
                        [
                            ...ancestors(),
                            environment("dev", ["shared"]),
                            ...otherRequestWithScript(
                                'bru.setVar("shared", "x");',
                            ),
                        ],
                        { configuredEnvironmentName: "dev" },
                    );
                    const labels = result?.map(({ label }) => label);

                    expect(labels).toContain("fromCollection");
                    expect(labels).not.toContain("shared");
                },
            );

            it("offers a variable in the value of a header with the same name", async () => {
                const result = await requestCompletions(
                    format,
                    toTestFile({
                        item: new BrunoRequestFile(requestPath),
                        content:
                            format == CollectionFormat.Bru
                                ? `headers {\n  shared: {{${CURSOR}\n}\n`
                                : `http:\n  method: GET\n  url: x\n  headers:\n    - name: shared\n      value: "{{${CURSOR}"\n`,
                    }),
                    ancestors(),
                );

                expect(Object.keys(getDescriptions(result))).toContain(
                    "shared",
                );
            });

            it("does not offer them in the value of a post-response variable", async () => {
                const result = await requestCompletions(
                    format,
                    requestWithPostResponseVariable(`{{${CURSOR}`),
                    ancestors(),
                );

                expect(getDescriptions(result)).toEqual({});
            });

            it("only offers names for variables set by scripts that are not just read in the value of a post-response variable", async () => {
                const [outer, inner, source] = otherRequestWithScript(
                    `bru.setVar("${CURSOR}", "x");`,
                );

                const result = await requestCompletions(format, source, [
                    outer,
                    inner,
                    requestWithPostResponseVariable("{{inPostResponse}}"),
                    toTestFile({
                        item: new BrunoRequestFile(
                            join(innerPath, `last.${extension}`),
                            3,
                        ),
                        content:
                            format == CollectionFormat.Bru
                                ? "get {\n  url: {{inUrl}}\n}\n"
                                : 'http:\n  method: GET\n  url: "{{inUrl}}"\n',
                    }),
                ]);
                const labels = result?.map(({ label }) => label);

                expect(labels).toContain("inUrl");
                expect(labels).not.toContain("inPostResponse");
            });

            it("only offers the variables of a folder settings file and its ancestors", async () => {
                const result = await requestCompletions(
                    format,
                    settingsFile(
                        new BrunoFolderSettingsFile(
                            join(outerPath, `${folderFileName}`),
                        ),
                        ["unsaved"],
                    ),
                    [...ancestors(), request(requestPath, ["fromRequest"])],
                );

                expect(getDescriptions(result)).toEqual({
                    // The content of the open document is used instead of the cached one.
                    unsaved: "folder variable",
                    fromCollection: `collection variable · ${join("..", collectionFileName)}`,
                    shared: `collection variable · ${join("..", collectionFileName)}`,
                });
            });

            it("only offers the own variables in the collection settings file", async () => {
                const result = await requestCompletions(
                    format,
                    settingsFile(
                        new BrunoCollectionSettingsFile(
                            absolutePath(`collection/${collectionFileName}`),
                        ),
                        ["own"],
                    ),
                    ancestors(),
                );

                expect(getDescriptions(result)).toEqual({
                    own: "collection variable",
                });
            });

            it.each([
                ["an environment variable", 'bru.setEnvVar("name", "x");'],
                ["a global variable", 'bru.setGlobalEnvVar("name", "x");'],
            ])(
                "only offers the request variable if another request sets %s of the same name",
                async (_, code) => {
                    const result = await completionsInUrl(
                        ["name"],
                        otherRequestWithScript(code),
                    );

                    expect(
                        result
                            ?.filter(({ label }) => label == "name")
                            .map(
                                ({ labelDetails }) => labelDetails?.description,
                            ),
                    ).toEqual(["request variable"]);
                },
            );

            it("does not offer a request variable if another request sets a runtime variable of the same name", async () => {
                const result = await completionsInUrl(
                    ["name"],
                    otherRequestWithScript('bru.setVar("name", "x");'),
                );

                expect(getDescriptions(result).name).toBeUndefined();
                expect(
                    result?.filter(({ label }) => label == "name"),
                ).toHaveLength(1);
            });

            it.each([
                ["a runtime variable", 'bru.setVar("name", "x");'],
                ["an environment variable", 'bru.setEnvVar("name", "x");'],
            ])(
                "does not offer a collection variable if another request sets %s of the same name",
                async (_, code) => {
                    const result = await completionsInUrl(
                        [],
                        [
                            directory(
                                absolutePath("collection"),
                                collectionFileName,
                                ["name"],
                            ),
                            ...otherRequestWithScript(code),
                        ],
                    );

                    expect(
                        result
                            ?.filter(({ label }) => label == "name")
                            .map(
                                ({ labelDetails }) => labelDetails?.description,
                            ),
                    ).toEqual([join("..", `other.${extension}`)]);
                },
            );

            it("offers both the variable of an environment and a global variable that a script sets if no environment is configured", async () => {
                const result = await completionsInUrl(
                    [],
                    [
                        environment("dev", ["name"]),
                        ...otherRequestWithScript(
                            'bru.setGlobalEnvVar("name", "x");',
                        ),
                    ],
                );

                expect(
                    result
                        ?.filter(({ label }) => label == "name")
                        .map(({ labelDetails }) => labelDetails?.description),
                ).toEqual([join("..", `other.${extension}`), "Env 'dev'"]);
            });

            it("only offers the collection variable if another request sets a global variable of the same name", async () => {
                const result = await completionsInUrl(
                    [],
                    [
                        directory(
                            absolutePath("collection"),
                            collectionFileName,
                            ["name"],
                        ),
                        ...otherRequestWithScript(
                            'bru.setGlobalEnvVar("name", "x");',
                        ),
                    ],
                );

                expect(
                    result
                        ?.filter(({ label }) => label == "name")
                        .map(({ labelDetails }) => labelDetails?.description),
                ).toEqual([
                    `collection variable · ${collectionSettingsFromRequest}`,
                ]);
            });

            it("does not list the definitions of the same file as overridden if it defines the variable multiple times", async () => {
                const result = await completionsInUrl(
                    ["name", "name"],
                    [
                        directory(
                            absolutePath("collection"),
                            collectionFileName,
                            ["name", "name"],
                        ),
                    ],
                );

                const items = result?.filter(({ label }) => label == "name");
                expect(items).toHaveLength(1);
                expect(items?.[0].detail).toBe(
                    `Overrides the collection variable in ${collectionSettingsFromRequest}.`,
                );
            });

            describe("with environment variables of the same name", () => {
                const collectionVariable = () =>
                    directory(absolutePath("collection"), collectionFileName, [
                        "name",
                    ]);
                const devEnvironment = () => environment("dev", ["name"]);

                it("offers the environment variable instead of a collection variable that the configured environment overrides", async () => {
                    const result = await completionsInUrl(
                        [],
                        [collectionVariable(), devEnvironment()],
                        { configuredEnvironmentName: "dev" },
                    );

                    expect(
                        getScriptVariableItem(result, "name"),
                    ).toBeUndefined();
                    expect(
                        result?.find(
                            ({ label, labelDetails }) =>
                                label == "name" &&
                                labelDetails?.description == "Env 'dev'",
                        )?.detail,
                    ).toBe(
                        `Overrides the collection variable in ${collectionSettingsFromRequest}.`,
                    );
                });

                it("mentions the collection and global variables that the environment variable overrides", async () => {
                    const result = await completionsInUrl(
                        [],
                        [collectionVariable(), devEnvironment()],
                        { configuredEnvironmentName: "dev", brunoWorkspace },
                    );

                    const items = result?.filter(
                        ({ label }) => label == "name",
                    );
                    expect(items).toHaveLength(1);
                    expect(items?.[0].detail).toBe(
                        `Overrides the collection variable in ${collectionSettingsFromRequest} and the global environment variable.`,
                    );
                });

                it("notes that the selected environment may override a collection variable if none is configured", async () => {
                    const result = await completionsInUrl(
                        [],
                        [collectionVariable(), devEnvironment()],
                    );

                    const item = getScriptVariableItem(result, "name");
                    expect(item?.detail).toBe(
                        "May be overridden by the variable of the selected environment.",
                    );
                    expect(item?.sortText?.startsWith("b_")).toBe(true);
                });

                it("notes that the selected environment may override a collection variable if the configured one does not exist", async () => {
                    const result = await completionsInUrl(
                        [],
                        [collectionVariable(), devEnvironment()],
                        { configuredEnvironmentName: "renamed" },
                    );

                    expect(getScriptVariableItem(result, "name")?.detail).toBe(
                        "May be overridden by the variable of the selected environment.",
                    );
                });

                it("mentions the overridden global variable even if the selected environment may override the collection variable", async () => {
                    const result = await completionsInUrl(
                        [],
                        [collectionVariable(), devEnvironment()],
                        { brunoWorkspace },
                    );

                    expect(getScriptVariableItem(result, "name")?.detail).toBe(
                        "May be overridden by the variable of the selected environment. Overrides the global environment variable.",
                    );
                });

                it("offers a collection variable without note if the environment that defines the variable is not configured", async () => {
                    const result = await completionsInUrl(
                        [],
                        [
                            collectionVariable(),
                            devEnvironment(),
                            environment("prod", []),
                        ],
                        { configuredEnvironmentName: "prod" },
                    );

                    expect(
                        getScriptVariableItem(result, "name")?.detail,
                    ).toBeUndefined();
                });

                it("offers a folder variable only once and mentions the environment variable that it overrides", async () => {
                    const result = await completionsInUrl(
                        [],
                        [
                            directory(innerPath, folderFileName, ["name"]),
                            devEnvironment(),
                        ],
                        { configuredEnvironmentName: "dev" },
                    );

                    expect(
                        result?.filter(({ label }) => label == "name"),
                    ).toHaveLength(1);
                    const item = getScriptVariableItem(result, "name");
                    expect(item?.detail).toBe(
                        "Overrides the variable of the environment 'dev'.",
                    );
                    expect(item?.sortText?.startsWith("b_")).toBe(true);
                });

                it("offers a request variable without mentioning environments that are not relevant", async () => {
                    const result = await completionsInUrl(
                        ["name"],
                        [devEnvironment(), environment("prod", ["name"])],
                        { configuredEnvironmentName: "dev" },
                    );

                    expect(
                        result?.filter(({ label }) => label == "name"),
                    ).toHaveLength(1);
                    expect(getScriptVariableItem(result, "name")?.detail).toBe(
                        "Overrides the variable of the environment 'dev'.",
                    );
                });

                it("offers a variable that is defined in an environment and a global environment only once", async () => {
                    const result = await completionsInUrl(
                        [],
                        [devEnvironment()],
                        { configuredEnvironmentName: "dev", brunoWorkspace },
                    );

                    const items = result?.filter(
                        ({ label }) => label == "name",
                    );
                    expect(items).toHaveLength(1);
                    expect(items?.[0].labelDetails?.description).toBe(
                        "Env 'dev'",
                    );
                    expect(items?.[0].detail).toBe(
                        "Overrides the global environment variable.",
                    );
                });

                it("offers the global variable if only an environment that is not configured defines the variable", async () => {
                    const result = await completionsInUrl(
                        [],
                        [devEnvironment(), environment("prod", [])],
                        { configuredEnvironmentName: "prod", brunoWorkspace },
                    );

                    expect(
                        result
                            ?.filter(({ label }) => label == "name")
                            .map(
                                ({ labelDetails }) => labelDetails?.description,
                            ),
                    ).toEqual(["Env 'dev'", "Global env 'global'"]);
                });

                it("also offers the global variable if no environment is configured", async () => {
                    const result = await completionsInUrl(
                        [],
                        [devEnvironment()],
                        { brunoWorkspace },
                    );

                    expect(
                        result
                            ?.filter(({ label }) => label == "name")
                            .map(
                                ({ labelDetails }) => labelDetails?.description,
                            ),
                    ).toEqual(["Env 'dev'", "Global env 'global'"]);
                });

                it("only offers the variable of the configured environment if another request only sets a global variable", async () => {
                    const result = await completionsInUrl(
                        [],
                        [
                            collectionVariable(),
                            devEnvironment(),
                            ...otherRequestWithScript(
                                'bru.setGlobalEnvVar("name", "x");',
                            ),
                        ],
                        { configuredEnvironmentName: "dev" },
                    );

                    expect(
                        result
                            ?.filter(({ label }) => label == "name")
                            .map(
                                ({ labelDetails }) => labelDetails?.description,
                            ),
                    ).toEqual(["Env 'dev'"]);
                });

                it("offers a request variable only once and mentions the global variable that it overrides", async () => {
                    const result = await completionsInUrl(["name"], [], {
                        brunoWorkspace,
                    });

                    expect(
                        result?.filter(({ label }) => label == "name"),
                    ).toHaveLength(1);
                    expect(getScriptVariableItem(result, "name")?.detail).toBe(
                        "Overrides the global environment variable.",
                    );
                });

                it("offers a collection variable only once if the environment is not configured", async () => {
                    const result = await completionsInUrl(
                        [],
                        [collectionVariable(), devEnvironment()],
                    );

                    expect(
                        result?.filter(({ label }) => label == "name"),
                    ).toHaveLength(1);
                });
            });
        });

        describe("hovers", () => {
            const devEnvironment = () => environment("dev", ["name"]);
            const collection = () =>
                directory(absolutePath("collection"), collectionFileName, [
                    "name",
                ]);
            const folder = () => directory(innerPath, folderFileName, ["name"]);

            it("lists all definitions and marks the request variable as used", () => {
                const text = hover(
                    ["name"],
                    [
                        collection(),
                        directory(outerPath, folderFileName, ["name"]),
                        folder(),
                        devEnvironment(),
                    ],
                    { configuredEnvironmentName: "dev", brunoWorkspace },
                );

                expect(text).toContain(
                    [
                        `| \`.\` | request | \`${requestVarsSection}\` | &#x2611; |`,
                        `| \`${folderFileName}\` | folder | \`${settingsVarsSection}\` | overridden |`,
                        `| \`${outerFolderSettings}\` | folder | \`${settingsVarsSection}\` | overridden |`,
                        `| \`${collectionSettingsFromRequest}\` | collection | \`${settingsVarsSection}\` | overridden |`,
                    ].join("\n"),
                );
                expect(
                    text.match(/_Overridden by the request variable/g),
                ).toHaveLength(2);
            });

            it("shows that a folder variable overrides the environment variable", () => {
                const text = hover([], [folder(), devEnvironment()], {
                    configuredEnvironmentName: "dev",
                });

                expect(text).toContain("| folder |");
                expect(text).toContain("&#x2611; |");
                expect(text).toContain(
                    `_Overridden by the folder variable in \`${folderFileName}\`._`,
                );
            });

            it("shows that an environment variable overrides collection and global variables", () => {
                const text = hover([], [collection(), devEnvironment()], {
                    configuredEnvironmentName: "dev",
                    brunoWorkspace,
                });

                expect(text).toContain(
                    "_Bruno uses the definition of the environment `dev`._",
                );
                expect(text).toContain(
                    "_Overridden by the variable of the environment `dev`._",
                );
                expect(text).toContain("| overridden |");
            });

            it("shows that a secret environment variable overrides the collection variable", () => {
                const text = hover(
                    [],
                    [collection(), environment("dev", [{ secret: "name" }])],
                    { configuredEnvironmentName: "dev" },
                );

                expect(text).toContain(
                    "_Bruno uses the definition of the environment `dev`._",
                );
                expect(text).toContain("| overridden |");
            });

            it("shows which definition Bruno uses for a read in the value of a pre-request variable", () => {
                const text = getHoverText(
                    requestHover(
                        format,
                        requestWithPreRequestVariable(
                            "url",
                            `{{na${CURSOR}me}}/api`,
                        ),
                        [collection(), folder(), devEnvironment()],
                        { configuredEnvironmentName: "dev" },
                    ),
                );

                expect(text).toContain(
                    `| \`${folderFileName}\` | folder | \`${settingsVarsSection}\` | &#x2611; |`,
                );
                expect(text).toContain(
                    `_Overridden by the folder variable in \`${folderFileName}\`._`,
                );
            });

            it("shows that a collection variable overrides the global variable", () => {
                const text = hover([], [collection()], { brunoWorkspace });

                expect(text).toContain(
                    `_Overridden by the collection variable in \`${collectionSettingsFromRequest}\`._`,
                );
                expect(text).toContain("| &#x2611; |");
            });

            it.each([
                ["no environment is configured", undefined],
                ["the configured environment does not exist", "renamed"],
            ])(
                "marks nothing if %s and the result depends on it",
                (_, configuredEnvironmentName) => {
                    const text = hover([], [collection(), devEnvironment()], {
                        configuredEnvironmentName,
                    });

                    expect(text).toContain(
                        "_Depends on the selected environment._",
                    );
                    expect(text).not.toContain("| &#x2611; |");
                    expect(text).not.toContain("overridden |");
                },
            );

            it.each([
                ["a variable", `na${CURSOR}me`],
                ["a dynamic Bruno variable", `$gu${CURSOR}id`],
                [
                    "a variable of the `.env` file",
                    `process.env.API_${CURSOR}KEY`,
                ],
            ])(
                "shows nothing for %s in the value of a post-response variable",
                (_, variable) => {
                    const result = requestHover(
                        format,
                        requestWithPostResponseVariable(`{{${variable}}}`),
                        [collection(), folder(), devEnvironment()],
                        {
                            configuredEnvironmentName: "dev",
                            processEnvKeys: ["API_KEY"],
                        },
                    );

                    expect(result).toBeUndefined();
                },
            );

            it("does not list reads in the value of a post-response variable for a variable that a script sets", () => {
                const [outer, inner, source] = otherRequestWithScript(
                    `bru.setVar("na${CURSOR}me", "x");`,
                );

                const result = requestHover(format, source, [
                    outer,
                    inner,
                    requestWithPostResponseVariable("{{name}}"),
                ]);

                expect(result).toBeUndefined();
            });

            it("shows that a collection variable overrides the global variable, even if the environment is not configured", () => {
                const text = hover([], [collection(), devEnvironment()], {
                    brunoWorkspace,
                });

                expect(text).toContain(
                    "_Depends on the selected environment._",
                );
                expect(text).toContain(
                    `_Overridden by the collection variable in \`${collectionSettingsFromRequest}\`._`,
                );
            });

            it("adds no override note for global variables without configured environment if only environments define the variable", () => {
                const text = hover([], [devEnvironment()], { brunoWorkspace });

                expect(text).not.toContain("_Overridden by");
            });

            it("adds no notes if there are only environment variables", () => {
                const text = hover([], [devEnvironment()]);

                expect(text).not.toContain("Depends on");
                expect(text).not.toContain("Request / folder / collection");
            });

            describe("in settings files", () => {
                const noteForDescendants = "_May be overridden for individual";
                const collectionSettings = () =>
                    settingsFile(
                        new BrunoCollectionSettingsFile(
                            absolutePath(`collection/${collectionFileName}`),
                        ),
                        ["name"],
                        `{{na${CURSOR}me}}`,
                    );
                const folderSettings = () =>
                    settingsFile(
                        new BrunoFolderSettingsFile(
                            join(outerPath, `${folderFileName}`),
                        ),
                        ["name"],
                        `{{na${CURSOR}me}}`,
                    );

                it.each([
                    [
                        "a folder variable",
                        () => folder(),
                        `the folder variable in \`${join("outer", "inner", folderFileName)}\``,
                    ],
                    [
                        "a request variable",
                        () => request(requestPath, ["name"]),
                        `the request variable in \`${join("outer", "inner", `request.${extension}`)}\``,
                    ],
                ])(
                    "mentions that %s can override the collection variable",
                    (_, getDefinition, expected) => {
                        const text = hoverInSettings(collectionSettings(), [
                            collection(),
                            getDefinition(),
                        ]);

                        expect(text).toContain("| &#x2611; |");
                        expect(text).toContain(
                            `${noteForDescendants} requests, e.g. by ${expected}._`,
                        );
                    },
                );

                it("mentions that nested folders can override the folder variable", () => {
                    const text = hoverInSettings(folderSettings(), [
                        directory(outerPath, folderFileName, ["name"]),
                        folder(),
                    ]);

                    expect(text).toContain(
                        `${noteForDescendants} requests, e.g. by the folder variable in \`${join("inner", folderFileName)}\`._`,
                    );
                });

                it("mentions that folders can override the variable of the configured environment", () => {
                    const text = hoverInSettings(
                        collectionSettings(),
                        [collection(), folder(), devEnvironment()],
                        { configuredEnvironmentName: "dev" },
                    );

                    expect(text).toContain(
                        "_Bruno uses the definition of the environment `dev`._",
                    );
                    expect(text).toContain(noteForDescendants);
                });

                it("adds no note if only unrelated folders define the variable or the definitions are disabled", () => {
                    const text = hoverInSettings(folderSettings(), [
                        collection(),
                        directory(outerPath, folderFileName, ["name"]),
                        // Only shares a name prefix with the folder.
                        directory(`${outerPath}2`, folderFileName, ["name"]),
                        directory(innerPath, folderFileName, [
                            "other",
                            { disabled: "name" },
                        ]),
                    ]);

                    expect(text).toContain("| &#x2611; |");
                    expect(text).not.toContain(noteForDescendants);
                });

                it("adds no note in requests", () => {
                    const text = hover(
                        [],
                        [
                            collection(),
                            request(join(innerPath, `other.${extension}`), [
                                "name",
                            ]),
                        ],
                    );

                    expect(text).not.toContain(noteForDescendants);
                });
            });

            it("mentions that runtime variables can override the definition", () => {
                const text = hover(
                    ["name"],
                    otherRequestWithScript('bru.setVar("name", "x");'),
                );

                expect(text).toContain("Dynamic references");
                expect(text).toContain("_May be overridden at runtime");
            });

            it.each([
                ["a collection variable", () => [collection()], undefined],
                [
                    "the variable of the configured environment",
                    () => [collection(), devEnvironment()],
                    "dev",
                ],
            ])(
                "mentions that environment variables set by scripts can override %s",
                (_, getDefinitions, configuredEnvironmentName) => {
                    const text = hover(
                        [],
                        [
                            ...getDefinitions(),
                            ...otherRequestWithScript(
                                'bru.setEnvVar("name", "x");',
                            ),
                        ],
                        { configuredEnvironmentName },
                    );

                    expect(text).toContain("_May be overridden at runtime");
                },
            );

            it.each([
                [
                    "an environment variable does not override a request variable",
                    'bru.setEnvVar("name", "x");',
                    ["name"],
                ],
                [
                    "a global variable does not override a collection variable",
                    'bru.setGlobalEnvVar("name", "x");',
                    [],
                ],
            ])(
                "adds no note for scripts if %s",
                (_, code, requestVariables) => {
                    const text = hover(requestVariables, [
                        collection(),
                        ...otherRequestWithScript(code),
                    ]);

                    expect(text).toContain("Dynamic references");
                    expect(text).toContain("&#x2611; |");
                    expect(text).not.toContain("_May be overridden at runtime");
                },
            );

            it("mentions that the own pre-request script can override the definition for a read in the value of a pre-request variable", () => {
                const text = getHoverText(
                    requestHover(
                        format,
                        toTestFile({
                            item: new BrunoRequestFile(requestPath, 2),
                            content:
                                format == CollectionFormat.Bru
                                    ? `vars:pre-request {\n  url: {{na${CURSOR}me}}/api\n}\n\n${scriptContent('bru.setVar("name", "x");')}`
                                    : `${scriptContent('bru.setVar("name", "x");')}  variables:\n    - name: url\n      value: "{{na${CURSOR}me}}/api"\n`,
                        }),
                        [folder()],
                    ),
                );

                expect(text).toContain("Dynamic references");
                expect(text).toContain("_May be overridden at runtime");
            });

            function hover(
                requestVariables: Variables,
                otherFiles: TestFile[],
                options?: RequestOptions,
            ) {
                return getHoverText(
                    requestHover(
                        format,
                        request(
                            requestPath,
                            requestVariables,
                            `{{na${CURSOR}me}}`,
                        ),
                        otherFiles,
                        options,
                    ),
                );
            }
        });

        async function completionsInUrl(
            requestVariables: Variables,
            otherFiles: TestFile[],
            options?: RequestOptions,
        ) {
            return requestCompletions(
                format,
                request(requestPath, requestVariables, `{{${CURSOR}`),
                otherFiles,
                options,
            );
        }

        function variablesContent(variables: Variables) {
            const entries = variables.map((variable) =>
                typeof variable == "string"
                    ? { name: variable, disabled: false }
                    : { name: variable.disabled, disabled: true },
            );

            if (entries.length == 0) {
                return "";
            }

            return format == CollectionFormat.Bru
                ? `vars:pre-request {\n${entries.map(({ name, disabled }) => `  ${disabled ? "~" : ""}${name}: value\n`).join("")}}\n`
                : `  variables:\n${entries.map(({ name, disabled }) => `    - name: ${name}\n      value: value\n${disabled ? "      disabled: true\n" : ""}`).join("")}`;
        }

        function settingsContent(variables: Variables, url?: string) {
            if (format == CollectionFormat.Bru) {
                return `${url ? `headers {\n  a: ${url}\n}\n` : ""}${variablesContent(variables)}`;
            }

            return `request:\n${url ? `  headers:\n    - name: a\n      value: "${url}"\n` : ""}${variablesContent(variables)}`;
        }

        /** The additional data of folder and collection settings are stored in the directory. */
        function directory(
            path: string,
            settingsFileName: string,
            variables: Variables,
        ): TestFile {
            return {
                item: new CollectionDirectory(
                    path,
                    join(path, settingsFileName),
                ),
                content: settingsContent(variables),
            };
        }

        function settingsFile(
            item: BrunoFolderSettingsFile | BrunoCollectionSettingsFile,
            variables: Variables,
            headerValue = `{{${CURSOR}`,
        ) {
            return toTestFile({
                item,
                content: settingsContent(variables, headerValue),
            });
        }

        function hoverInSettings(
            source: TestFile,
            otherFiles: TestFile[],
            options?: RequestOptions,
        ) {
            return getHoverText(
                requestHover(format, source, otherFiles, options),
            );
        }

        function requestWithPreRequestVariable(
            name: string,
            value: string,
            disabled = false,
        ) {
            return toTestFile({
                item: new BrunoRequestFile(requestPath, 2),
                content:
                    format == CollectionFormat.Bru
                        ? `get {\n  url: x\n}\n\nvars:pre-request {\n  ${disabled ? "~" : ""}${name}: ${value}\n}\n`
                        : `http:\n  method: GET\n  url: x\nruntime:\n  variables:\n    - name: "${name}"\n      value: "${value}"\n${disabled ? "      disabled: true\n" : ""}`,
            });
        }

        function requestWithPostResponseVariable(value: string) {
            return toTestFile({
                item: new BrunoRequestFile(requestPath, 2),
                content:
                    format == CollectionFormat.Bru
                        ? `vars:post-response {\n  token: ${value}\n}\n`
                        : `runtime:\n  actions:\n    - type: set-variable\n      selector:\n        expression: "${value}"\n      variable:\n        name: token\n`,
            });
        }

        function request(path: string, variables: Variables, url = "x") {
            return toTestFile({
                item: new BrunoRequestFile(path, 2),
                content:
                    format == CollectionFormat.Bru
                        ? `get {\n  url: ${url}\n}\n${variablesContent(variables)}`
                        : `http:\n  method: GET\n  url: "${url}"\nruntime:\n${variablesContent(variables)}`,
            });
        }

        /** A request that runs before the tested one and contains the given pre-request script. */
        function otherRequestWithScript(code: string) {
            return [
                // The order of the requests can only be determined if their folders are known.
                directory(outerPath, folderFileName, []),
                directory(innerPath, folderFileName, []),
                toTestFile({
                    item: new BrunoRequestFile(
                        join(innerPath, `other.${extension}`),
                        1,
                    ),
                    content: scriptContent(code),
                }),
            ];
        }

        function scriptContent(code: string) {
            return format == CollectionFormat.Bru
                ? `script:pre-request {\n  ${code}\n}\n`
                : `runtime:\n  scripts:\n    - type: before-request\n      code: |\n        ${code}\n`;
        }

        function environment(
            name: string,
            keys: (string | { secret: string })[],
        ): TestFile {
            return {
                item: createEnvironmentFile(
                    {
                        name,
                        variables: keys.map((key) =>
                            typeof key == "string"
                                ? { key }
                                : { key: key.secret, secret: true },
                        ),
                    },
                    format,
                ),
                content: "",
            };
        }
    },
);

/** Only considers the variables, not e.g. the dynamic Bruno variables. */
function getDescriptions(
    result: Awaited<ReturnType<typeof requestCompletions>>,
) {
    return Object.fromEntries(
        (result ?? [])
            .filter(({ labelDetails }) =>
                labelDetails?.description?.includes("variable"),
            )
            .filter(({ label }) => !label.startsWith("$"))
            .map(({ label, labelDetails }) => [
                label,
                labelDetails?.description,
            ]),
    );
}

function getScriptVariableItem(
    result: Awaited<ReturnType<typeof requestCompletions>>,
    name: string,
) {
    return result?.find(
        ({ label, labelDetails }) =>
            label == name && labelDetails?.description?.includes("variable"),
    );
}
