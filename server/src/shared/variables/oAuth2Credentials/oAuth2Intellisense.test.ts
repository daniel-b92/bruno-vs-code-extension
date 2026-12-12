import { describe, expect, it } from "@jest/globals";
import { join } from "path";
import { pathToFileURL } from "url";
import {
    BrunoRequestFile,
    CollectionDirectory,
    CollectionFormat,
    getCollectionSettingsFileName,
    getFileExtensionForFormat,
    getFolderSettingsFileName,
    OAUTH2_TOKEN_FIELDS,
    Position,
    Range,
} from "@global_shared";
import {
    createCollectionWithParsedFiles,
    getDocumentation,
    getHoverText,
} from "@global_shared/_testingUtils";
import { TypedCollectionItemProvider } from "../..";
import {
    handleCompletionRequest as handleJsCompletionRequest,
    handleCompletionRequestForJsFileInContextRoot,
} from "../../../jsFiles/completionItems/handleCompletionRequest";
import {
    handleHoverRequest as handleJsHoverRequest,
    handleHoverRequestForJsFileInContextRoot,
} from "../../../jsFiles/hover/handleHoverRequest";
import {
    CURSOR,
    requestCompletions,
    requestHover,
    TestFile,
    getJsBaseRequest,
    requestWithScript,
    requestWithUrl,
    toTestFile,
} from "../../_testingUtils/languageRequestTestUtils";

const FIELD_COUNT = OAUTH2_TOKEN_FIELDS.length;

describe.each([CollectionFormat.Bru, CollectionFormat.Yaml])(
    "OAuth2 token variables in files of the %s format",
    (format) => {
        const otherFiles = getFilesWithOAuth2Configs(format);

        describe("unsaved changes of the edited file", () => {
            const source = (url: string) =>
                requestWithUrlAndOAuth2(format, url, "new-token", "old-token");

            it("offers the token IDs of the current content instead of the saved one", async () => {
                const result = await requestCompletions(
                    format,
                    source(`https://x.com/{{$${CURSOR}`),
                );

                const labels = result?.map(({ label }) => label) ?? [];
                expect(labels).toContain("$oauth2.new-token.access_token");
                expect(
                    labels.filter((label) => label.includes("old-token")),
                ).toEqual([]);
            });

            it("shows the hover for a token ID of the current content only", () => {
                const hoverFor = (tokenId: string) =>
                    requestHover(
                        format,
                        source(
                            `https://x.com/{{$oauth2.${tokenId}.acc${CURSOR}ess_token}}`,
                        ),
                    );

                expect(getHoverText(hoverFor("new-token"))).toContain(
                    "`new-token`",
                );
                expect(hoverFor("old-token")).toBeUndefined();
            });
        });

        describe("completions for {{...}}", () => {
            it("offers the fields of every token ID of the collection together with the dynamic variables for '{{$'", async () => {
                const result = await requestCompletions(
                    format,
                    requestWithUrl(format, `https://x.com/{{$${CURSOR}`),
                    otherFiles,
                );

                const labels = result?.map(({ label }) => label) ?? [];
                expect(labels).toContain("$guid");
                expect(
                    labels.filter((label) => label.startsWith("$oauth2.")),
                ).toEqual(
                    [
                        "collection-token",
                        "folder-token",
                        "request-token",
                    ].flatMap((id) =>
                        OAUTH2_TOKEN_FIELDS.map(
                            ({ name }) => `$oauth2.${id}.${name}`,
                        ),
                    ),
                );
            });

            it("offers the six fields of the issue and the field 'created_at'", async () => {
                const result = await requestCompletions(
                    format,
                    requestWithUrl(format, `https://x.com/{{$oauth2.${CURSOR}`),
                    otherFiles,
                );

                expect(
                    result
                        ?.filter(({ label }) =>
                            label.startsWith("$oauth2.request-token."),
                        )
                        .map(({ label }) => label.split(".").pop()),
                ).toEqual([
                    "access_token",
                    "refresh_token",
                    "id_token",
                    "token_type",
                    "expires_in",
                    "scope",
                    "created_at",
                ]);
            });

            it("only offers the token variables once '$oauth2.' was typed", async () => {
                const result = await requestCompletions(
                    format,
                    requestWithUrl(
                        format,
                        `https://x.com/{{$oauth2.folder${CURSOR}`,
                    ),
                    otherFiles,
                );

                expect(result).toHaveLength(3 * FIELD_COUNT);
                expect(result?.[0]).toMatchObject({
                    kind: 6,
                    labelDetails: { description: "OAuth2 token" },
                    textEdit: expect.objectContaining({
                        newText: "$oauth2.collection-token.access_token}}",
                    }),
                });
                expect(getDocumentation(result?.[0])).toContain(
                    "`collection-token`",
                );
            });

            it.each(["", "oauth", "o"])(
                "does not offer the token variables if '%s' was typed",
                async (typed) => {
                    const result = await requestCompletions(
                        format,
                        requestWithUrl(
                            format,
                            `https://x.com/{{${typed}${CURSOR}`,
                        ),
                        otherFiles,
                    );

                    expect(
                        (result ?? []).filter(({ label }) =>
                            label.startsWith("$oauth2."),
                        ),
                    ).toEqual([]);
                },
            );

            it("offers nothing without any OAuth2 config", async () => {
                const result = await requestCompletions(
                    format,
                    requestWithUrl(format, `https://x.com/{{$oauth2.${CURSOR}`),
                );

                expect(result ?? []).toEqual([]);
            });
        });

        describe("hovers for {{...}}", () => {
            it("lists the files and sections that define the token ID", () => {
                const result = requestHover(
                    format,
                    requestWithUrl(
                        format,
                        `https://x.com/{{$oauth2.folder-token.acc${CURSOR}ess_token}}`,
                    ),
                    otherFiles,
                );

                const text = getHoverText(result);
                expect(text).toContain("`folder-token`");
                expect(text).toContain(
                    `[\`${join("lib", getFolderSettingsFileName(format))}\`](${pathToFileURL(`/collection/lib/${getFolderSettingsFileName(format)}`).href}#L${getTokenLine(format)})`,
                );
                expect(text).toContain(
                    format == CollectionFormat.Bru
                        ? "`auth:oauth2`"
                        : "`request.auth`",
                );
                expect(text).not.toContain("share one token");
            });

            it("accepts any field for known token IDs", () => {
                const result = requestHover(
                    format,
                    requestWithUrl(
                        format,
                        `https://x.com/{{$oauth2.folder-token.some${CURSOR}_other}}`,
                    ),
                    otherFiles,
                );

                expect(getHoverText(result)).toContain("`folder-token`");
            });

            it("lists all definitions of a token ID that is used by several configs", () => {
                const result = requestHover(
                    format,
                    requestWithUrl(
                        format,
                        `https://x.com/{{$oauth2.shared.acc${CURSOR}ess_token}}`,
                    ),
                    [
                        ...otherFiles,
                        {
                            item: new BrunoRequestFile(
                                `/collection/a${getFileExtensionForFormat(format)}`,
                            ),
                            content: requestWithOAuth2(format, "shared"),
                        },
                        {
                            item: new BrunoRequestFile(
                                `/collection/b${getFileExtensionForFormat(format)}`,
                            ),
                            content: requestWithOAuth2(format, "shared"),
                        },
                    ],
                );

                const text = getHoverText(result);
                expect(text).toContain(`a${getFileExtensionForFormat(format)}`);
                expect(text).toContain(`b${getFileExtensionForFormat(format)}`);
                expect(text).toContain("token URLs match");
            });

            it("shows no hover for an unknown token ID", () => {
                const result = requestHover(
                    format,
                    requestWithUrl(
                        format,
                        `https://x.com/{{$oauth2.unknown.acc${CURSOR}ess_token}}`,
                    ),
                    otherFiles,
                );

                expect(result).toBeUndefined();
            });
        });

        describe("bru.getOauth2CredentialVar in scripts", () => {
            it("suggests the variable names of all token IDs", async () => {
                const result = await requestCompletions(
                    format,
                    requestWithScript(
                        format,
                        `bru.getOauth2CredentialVar("$oauth2.${CURSOR}");`,
                    ),
                    otherFiles,
                );

                expect(result).toHaveLength(3 * FIELD_COUNT);
                expect(result?.[0]).toMatchObject({
                    label: "$oauth2.collection-token.access_token",
                    textEdit: {
                        newText: "$oauth2.collection-token.access_token",
                    },
                });
            });

            it("shows the hover for the token ID", () => {
                const result = requestHover(
                    format,
                    requestWithScript(
                        format,
                        `bru.getOauth2CredentialVar("$oauth2.request-token.acc${CURSOR}ess_token");`,
                    ),
                    otherFiles,
                );

                expect(getHoverText(result)).toContain("`request-token`");
            });

            it("shows no hover for an unknown token ID", () => {
                const result = requestHover(
                    format,
                    requestWithScript(
                        format,
                        `bru.getOauth2CredentialVar("$oauth2.nope.acc${CURSOR}ess_token");`,
                    ),
                    otherFiles,
                );

                expect(result).toBeUndefined();
            });
        });

        describe("bru.resetOauth2Credential in scripts", () => {
            it("suggests the plain token IDs", async () => {
                const result = await requestCompletions(
                    format,
                    requestWithScript(
                        format,
                        `bru.resetOauth2Credential("${CURSOR}");`,
                    ),
                    otherFiles,
                );

                expect(result?.map(({ label }) => label)).toEqual([
                    "collection-token",
                    "folder-token",
                    "request-token",
                ]);
            });

            it("replaces the typed text", async () => {
                const result = await requestCompletions(
                    format,
                    requestWithScript(
                        format,
                        `bru.resetOauth2Credential("fol${CURSOR}");`,
                    ),
                    otherFiles,
                );

                expect(
                    result?.find(({ label }) => label == "folder-token")
                        ?.textEdit,
                ).toMatchObject({ newText: "folder-token" });
            });

            it("shows the hover for the token ID", () => {
                const result = requestHover(
                    format,
                    requestWithScript(
                        format,
                        `bru.resetOauth2Credential("folder${CURSOR}-token");`,
                    ),
                    otherFiles,
                );

                expect(getHoverText(result)).toContain("`folder-token`");
            });

            it("shows no hover for an unknown token ID", () => {
                const result = requestHover(
                    format,
                    requestWithScript(
                        format,
                        `bru.resetOauth2Credential("unk${CURSOR}nown");`,
                    ),
                    otherFiles,
                );

                expect(result).toBeUndefined();
            });
        });

        it("does not offer the references to the token variables as variables of other files", async () => {
            const result = await requestCompletions(
                format,
                requestWithScript(format, `bru.setVar("${CURSOR}", "x");`),
                [
                    {
                        item: new BrunoRequestFile(
                            `/collection/other${getFileExtensionForFormat(format)}`,
                        ),
                        content: requestWithScript(
                            format,
                            `bru.resetOauth2Credential("some-id");`,
                        ).content,
                    },
                ],
            );

            expect(result?.map(({ label }) => label) ?? []).toEqual([]);
        });

        it.each([
            "{{$oauth2.some-id.access_token}}",
            "{{$guid}}",
            "{{process.env.KEY}}",
        ])(
            "does not offer %s from the URL of another file as a variable to set",
            async (reference) => {
                const result = await requestCompletions(
                    format,
                    {
                        ...requestWithScript(
                            format,
                            `bru.setVar("${CURSOR}", "x");`,
                        ),
                        item: new BrunoRequestFile(
                            `/collection/request${getFileExtensionForFormat(format)}`,
                            1,
                        ),
                    },
                    [
                        {
                            item: new BrunoRequestFile(
                                `/collection/other${getFileExtensionForFormat(format)}`,
                                2,
                            ),
                            content: requestWithUrl(
                                format,
                                `https://x.com/${reference}`,
                            ).content,
                        },
                    ],
                );

                expect(result?.map(({ label }) => label) ?? []).toEqual([]);
            },
        );
    },
);

describe("OAuth2 token variables in Bru files", () => {
    it.each([
        ["without `credentials_id`", ""],
        ["with an empty `credentials_id`", "  credentials_id:\n"],
        ["with a disabled `credentials_id`", "  ~credentials_id: x\n"],
    ])("uses the ID 'credentials' for an OAuth2 config %s", async (_, line) => {
        const result = await requestCompletions(
            CollectionFormat.Bru,
            requestWithUrl(CollectionFormat.Bru, `{{$oauth2.${CURSOR}`),
            [
                {
                    item: new BrunoRequestFile("/collection/other.bru"),
                    content: `auth:oauth2 {\n  grant_type: password\n${line}}\n`,
                },
            ],
        );

        expect(result?.[0].label).toBe("$oauth2.credentials.access_token");
    });

    it("ignores configs without a known grant type", async () => {
        const result = await requestCompletions(
            CollectionFormat.Bru,
            requestWithUrl(CollectionFormat.Bru, `{{$oauth2.${CURSOR}`),
            [
                {
                    item: new BrunoRequestFile("/collection/other.bru"),
                    content: `auth:oauth2 {\n  credentials_id: x\n}\n`,
                },
            ],
        );

        expect(result ?? []).toEqual([]);
    });

    it("supports token IDs with dots in hovers", () => {
        const result = requestHover(
            CollectionFormat.Bru,
            requestWithUrl(
                CollectionFormat.Bru,
                `{{$oauth2.my.id.access${CURSOR}_token}}`,
            ),
            [
                {
                    item: new BrunoRequestFile("/collection/other.bru"),
                    content: requestWithOAuth2(CollectionFormat.Bru, "my.id"),
                },
            ],
        );

        expect(getHoverText(result)).toContain("`my.id`");
    });
});

describe("OAuth2 token variables in Yaml files", () => {
    it("ignores configs without a token ID", async () => {
        const result = await requestCompletions(
            CollectionFormat.Yaml,
            requestWithUrl(CollectionFormat.Yaml, `{{$oauth2.${CURSOR}`),
            [
                {
                    item: new BrunoRequestFile("/collection/other.yml"),
                    content: `http:\n  auth:\n    type: oauth2\n    flow: implicit\n`,
                },
            ],
        );

        expect(result ?? []).toEqual([]);
    });

    it("replaces the typed name inside a quoted value", async () => {
        const result = await requestCompletions(
            CollectionFormat.Yaml,
            requestWithUrl(
                CollectionFormat.Yaml,
                `"{{$oauth2.request-token.acc${CURSOR}"`,
            ),
            getFilesWithOAuth2Configs(CollectionFormat.Yaml),
        );

        expect(
            result?.find(
                ({ label }) => label == "$oauth2.request-token.access_token",
            )?.textEdit,
        ).toEqual({
            newText: "$oauth2.request-token.access_token}}",
            range: new Range(new Position(2, 10), new Position(2, 35)),
        });
    });

    it("wraps the value in quotes when '{{' starts an unquoted value", async () => {
        const result = await requestCompletions(
            CollectionFormat.Yaml,
            requestWithUrl(
                CollectionFormat.Yaml,
                `{{$oauth2.request-token.acc${CURSOR}`,
            ),
            getFilesWithOAuth2Configs(CollectionFormat.Yaml),
        );

        const item = result?.find(
            ({ label }) => label == "$oauth2.request-token.access_token",
        );
        expect(item?.filterText).toBe("{{$oauth2.request-token.access_token");
        expect(item?.textEdit).toMatchObject({
            newText: `"{{$oauth2.request-token.access_token}}"`,
        });
    });

    it.each(["graphql", "websocket"])(
        "reads the token ID of %s requests",
        async (type) => {
            const result = await requestCompletions(
                CollectionFormat.Yaml,
                requestWithUrl(CollectionFormat.Yaml, `{{$oauth2.${CURSOR}`),
                [
                    {
                        item: new BrunoRequestFile("/collection/other.yml"),
                        content: `${type}:\n  auth:\n    type: oauth2\n    flow: implicit\n    tokenConfig:\n      id: from-${type}\n`,
                    },
                ],
            );

            expect(result?.[0].label).toBe(`$oauth2.from-${type}.access_token`);
        },
    );
});

describe("OAuth2 token variables in JS files", () => {
    const format = CollectionFormat.Bru;
    const files = getFilesWithOAuth2Configs(format);

    it.each([
        ['bru.getOauth2CredentialVar("$oauth2.")', 3 * FIELD_COUNT],
        ['bru.resetOauth2Credential("")', 3],
    ])(
        "suggests the names for '%s' within a collection",
        async (text, count) => {
            const { collection } =
                createCollectionWithParsedFiles<TypedCollectionItemProvider>(
                    files,
                    format,
                );

            const result = await handleJsCompletionRequest({
                baseRequest: getJsBaseRequest(
                    text,
                    new Position(0, text.length - 2),
                ),
                collection,
                itemProvider: {} as TypedCollectionItemProvider,
            });

            expect(result).toHaveLength(count);
        },
    );

    it("merges the token IDs of all collections within a shared context root", async () => {
        const collectionA =
            createCollectionWithParsedFiles<TypedCollectionItemProvider>(
                files,
                format,
                "/ws/colA",
            ).collection;
        const collectionB =
            createCollectionWithParsedFiles<TypedCollectionItemProvider>(
                [
                    {
                        item: new BrunoRequestFile("/ws/colB/request.bru"),
                        content: requestWithOAuth2(format, "only-b"),
                    },
                ],
                format,
                "/ws/colB",
            ).collection;

        const result = await handleCompletionRequestForJsFileInContextRoot({
            baseRequest: getJsBaseRequest(
                'bru.resetOauth2Credential("")',
                new Position(0, 27),
            ),
            collections: [
                { collection: collectionA },
                { collection: collectionB },
            ],
        });

        expect(result?.map(({ label }) => label)).toEqual([
            "collection-token",
            "folder-token",
            "request-token",
            "only-b",
        ]);
    });

    it("shows the hover within a collection", () => {
        const { collection } =
            createCollectionWithParsedFiles<TypedCollectionItemProvider>(
                files,
                format,
            );

        const result = handleJsHoverRequest({
            baseRequest: getJsBaseRequest(
                'bru.getOauth2CredentialVar("$oauth2.folder-token.access_token")',
                new Position(0, 40),
            ),
            collection,
            itemProvider: {} as TypedCollectionItemProvider,
        });

        expect(getHoverText(result)).toContain("`folder-token`");
    });

    it("shows the collection names in the hover within a shared context root", async () => {
        const collectionA =
            createCollectionWithParsedFiles<TypedCollectionItemProvider>(
                files,
                format,
                "/ws/colA",
            ).collection;
        const collectionB =
            createCollectionWithParsedFiles<TypedCollectionItemProvider>(
                [
                    {
                        item: new BrunoRequestFile("/ws/colB/request.bru"),
                        content: requestWithOAuth2(format, "folder-token"),
                    },
                ],
                format,
                "/ws/colB",
            ).collection;

        const result = await handleHoverRequestForJsFileInContextRoot({
            baseRequest: getJsBaseRequest(
                'bru.resetOauth2Credential("folder-token")',
                new Position(0, 35),
            ),
            collections: [
                { collection: collectionA },
                { collection: collectionB },
            ],
        });

        const text = getHoverText(result);
        expect(text).toContain("collection `colA`");
        expect(text).toContain("collection `colB`");
        // Tokens are stored per collection, so the definitions of different collections never share one.
        expect(text).not.toContain("share one token");
    });

    it("shows no hover for an unknown token ID", () => {
        const { collection } =
            createCollectionWithParsedFiles<TypedCollectionItemProvider>(
                files,
                format,
            );

        const result = handleJsHoverRequest({
            baseRequest: getJsBaseRequest(
                'bru.resetOauth2Credential("unknown")',
                new Position(0, 30),
            ),
            collection,
            itemProvider: {} as TypedCollectionItemProvider,
        });

        expect(result).toBeUndefined();
    });
});

/** Configs at collection, folder and request level with the IDs `collection-token`, `folder-token` and `request-token`. */
function getFilesWithOAuth2Configs(format: CollectionFormat): TestFile[] {
    return [
        {
            item: new CollectionDirectory(
                "/collection",
                `/collection/${getCollectionSettingsFileName(format)}`,
            ),
            content: settingsWithOAuth2(format, "collection-token"),
        },
        {
            item: new CollectionDirectory(
                "/collection/lib",
                `/collection/lib/${getFolderSettingsFileName(format)}`,
                1,
            ),
            content: settingsWithOAuth2(format, "folder-token"),
        },
        {
            item: new BrunoRequestFile(
                `/collection/lib/other${getFileExtensionForFormat(format)}`,
            ),
            content: requestWithOAuth2(format, "request-token"),
        },
    ];
}

/** The (zero-based) line of the token ID in the settings files of `getFilesWithOAuth2Configs`, plus one. */
function getTokenLine(format: CollectionFormat) {
    return format == CollectionFormat.Bru ? 3 : 6;
}

function settingsWithOAuth2(format: CollectionFormat, tokenId: string) {
    return format == CollectionFormat.Bru
        ? `auth:oauth2 {\n  grant_type: client_credentials\n  credentials_id: ${tokenId}\n}\n`
        : `request:\n  auth:\n    type: oauth2\n    flow: client_credentials\n    tokenConfig:\n      id: ${tokenId}\n`;
}

function requestWithOAuth2(format: CollectionFormat, tokenId: string) {
    return format == CollectionFormat.Bru
        ? `auth:oauth2 {\n  grant_type: client_credentials\n  credentials_id: ${tokenId}\n}\n`
        : `http:\n  method: GET\n  url: https://x.com\n  auth:\n    type: oauth2\n    flow: client_credentials\n    tokenConfig:\n      id: ${tokenId}\n`;
}

/** The document contains the config with `tokenId`, while the saved content (see `cachedContent`) contains the one with `savedTokenId`. */
function requestWithUrlAndOAuth2(
    format: CollectionFormat,
    url: string,
    tokenId: string,
    savedTokenId: string,
) {
    const isBru = format == CollectionFormat.Bru;
    const withContent = (id: string) =>
        isBru
            ? `get {\n  url: ${url}\n}\n\n${requestWithOAuth2(format, id)}`
            : requestWithOAuth2(format, id).replace(
                  "url: https://x.com",
                  `url: ${url}`,
              );

    return {
        ...toTestFile({
            item: new BrunoRequestFile(
                `/collection/request${getFileExtensionForFormat(format)}`,
            ),
            content: withContent(tokenId),
        }),
        cachedContent: withContent(savedTokenId).replace(CURSOR, ""),
    };
}
