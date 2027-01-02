import { describe, it, expect } from "@jest/globals";
import { parseDocument } from "yaml";
import {
    applyTextEdits,
    getYamlHttpRequestFile,
    pathParam,
    queryParam,
} from "@global_shared/_testingUtils";
import { CodeAction, Diagnostic } from "vscode-languageserver";
import { handleCodeActionRequest } from "./handleCodeActionRequest";
import { YamlDiagnosticCode } from "../diagnostics/yamlDiagnosticCodeEnum";
import { BrunoFileType, CollectionFormat } from "@global_shared";
import { createItemProviderStub } from "@global_shared/_testingUtils";
import { TypedCollectionItemProvider } from "../../shared/interfaces";
import { YamlFormatDiagnosticsProvider } from "../diagnostics/yamlFormatDiagnosticsProvider";

const uri = "file:///collection/request.yml";

describe("handleCodeActionRequest", () => {
    describe("query params", () => {
        it("offers both directions if the URL does not match 'params'", () => {
            const content = getYamlHttpRequestFile("/api?a=1&b=2", [
                queryParam("a", "1"),
                queryParam("c", "3"),
            ]);

            const actions = getActions(
                content,
                YamlDiagnosticCode.UrlNotMatchingQueryParams,
            );

            expect(actions.map(({ title }) => title)).toEqual([
                "Update URL to match query params in 'params'",
                "Update query params in 'params' to match URL",
            ]);
            expect(applyAction(content, actions[0])).toEqual(
                content.replace("/api?a=1&b=2", "/api?a=1&c=3"),
            );
            expect(applyAction(content, actions[1])).toEqual(
                getYamlHttpRequestFile("/api?a=1&b=2", [
                    queryParam("a", "1"),
                    queryParam("b", "2"),
                ]),
            );
        });

        it("updates query param values without deleting existing descriptions and comments", () => {
            const content = getYamlHttpRequestFile("/api?a=1&b=3", [
                { ...queryParam("a", "1"), description: "first" },
                { ...queryParam("b", "2"), description: "second" },
            ]).replace('value: "2"', 'value: "2" # keep');
            const [, updateParams] = getActions(
                content,
                YamlDiagnosticCode.UrlNotMatchingQueryParams,
            );
            expect(applyAction(content, updateParams)).toEqual(
                content.replace('value: "2"', 'value: "3"'),
            );
        });

        it("offers to fill a blank value without losing its annotation", () => {
            const content = getYamlHttpRequestFile("/api?a=5&b=2", [
                { ...queryParam("a", ""), description: "keep me" },
                queryParam("b", "2"),
            ]).replace('value: ""', "value: # note");
            const actions = getActions(
                content,
                YamlDiagnosticCode.UrlNotMatchingQueryParams,
            );
            const action = actions.find(
                ({ title }) =>
                    title === "Update query params in 'params' to match URL",
            );
            expect(action).toBeDefined();
            expect(applyAction(content, action!)).toEqual(
                content.replace("value: # note", 'value: "5" # note'),
            );
        });

        it("offers only the URL-to-params direction when the value key is missing", () => {
            const content = getYamlHttpRequestFile("/api?a=5", [
                { ...queryParam("a", ""), description: "keep me" },
            ]).replace('      value: ""\n', "");
            const actions = getActions(
                content,
                YamlDiagnosticCode.UrlNotMatchingQueryParams,
            );
            expect(actions.map(({ title }) => title)).toEqual([
                "Update query params in 'params' to match URL",
            ]);
            expect(applyAction(content, actions[0])).toEqual(
                content.replace(
                    'description: "keep me"',
                    'description: "keep me"\n      value: "5"',
                ),
            );
        });

        it("adds a missing value inside a flow mapping via the quick fix", () => {
            const content = getYamlHttpRequestFile("/api?a=1", [
                queryParam("a", ""),
            ]).replace(
                'name: a\n      value: ""\n      type: query',
                "{name: a, type: query, description: keep}",
            );
            const [updateParams] = getActions(
                content,
                YamlDiagnosticCode.UrlNotMatchingQueryParams,
            );
            const fixed = applyAction(content, updateParams);
            const parsed = parseDocument(fixed);
            expect(parsed.errors).toEqual([]);
            expect(
                (parsed.toJS() as { http: { params: unknown[] } }).http
                    .params[0],
            ).toEqual({
                name: "a",
                value: "1",
                type: "query",
                description: "keep",
            });
        });

        it.each(["red,blue", "red[blue]"])(
            "quotes a flow value in the quick fix: %s",
            (value) => {
                const content = getYamlHttpRequestFile("/api?a=" + value, [
                    queryParam("a", "old"),
                ]).replace(
                    'name: a\n      value: "old"\n      type: query',
                    "{name: a, value: old, type: query, description: keep}",
                );
                const [, updateParams] = getActions(
                    content,
                    YamlDiagnosticCode.UrlNotMatchingQueryParams,
                );
                const fixed = applyAction(content, updateParams);
                const parsed = parseDocument(fixed);
                expect(parsed.errors).toEqual([]);
                expect(
                    (parsed.toJS() as { http: { params: unknown[] } }).http
                        .params[0],
                ).toEqual({
                    name: "a",
                    value,
                    type: "query",
                    description: "keep",
                });
            },
        );

        it("does not offer to reorder entries when a reference would be moved", () => {
            const content = getYamlHttpRequestFile("/api?b=2&a=1", [
                { ...queryParam("a", "1"), description: "first" },
                { ...queryParam("b", "2"), description: "first" },
            ])
                .replace('description: "first"', "description: &note first")
                .replace('description: "first"', "description: *note");
            expect(
                getActions(
                    content,
                    YamlDiagnosticCode.UrlNotMatchingQueryParams,
                ).map(({ title }) => title),
            ).toEqual(["Update URL to match query params in 'params'"]);
        });

        it("removes the 'params' key if the URL has no query params", () => {
            const content = getYamlHttpRequestFile("/api", [
                queryParam("a", "1"),
            ]);

            const [, updateParams] = getActions(
                content,
                YamlDiagnosticCode.UrlNotMatchingQueryParams,
            );

            expect(applyAction(content, updateParams)).toEqual(
                getYamlHttpRequestFile("/api"),
            );
        });

        it("links the diagnostic to the fix", () => {
            const content = getYamlHttpRequestFile("/api?a=1");
            const diagnostic = getDiagnostic(
                YamlDiagnosticCode.UrlNotMatchingQueryParams,
            );

            const actions = handleCodeActionRequest({
                uri,
                fileContent: content,
                diagnostics: [diagnostic],
                fileType: BrunoFileType.RequestFile,
            });

            expect(actions.length).toBe(2);
            actions.forEach((action) =>
                expect(action.diagnostics).toEqual([diagnostic]),
            );
        });

        it("offers no query fixes if the value of a query param is not a string", () => {
            const content = getYamlHttpRequestFile("/api?id=5", [
                queryParam("id", "5"),
            ]).replace('value: "5"', "value: 6");

            expect(
                getActions(
                    content,
                    YamlDiagnosticCode.UrlNotMatchingQueryParams,
                ),
            ).toEqual([]);
        });

        it.each([
            ["path", pathParam("id", "5")],
            ["query", queryParam("id", "5")],
        ])(
            "offers the path params fix if the value of a %s param is not a string",
            (_, param) => {
                const content = getYamlHttpRequestFile("/api/:x", [
                    param,
                ]).replace('value: "5"', "value: 5");

                expect(
                    getActions(
                        content,
                        YamlDiagnosticCode.UrlNotMatchingPathParams,
                    ).map(({ title }) => title),
                ).toEqual(["Update path params in 'params' to match URL"]);
            },
        );

        it("does not offer to update 'params' if it is a flow sequence", () => {
            const content =
                getYamlHttpRequestFile("/api?a=1").concat("  params: []\n");

            expect(
                getActions(
                    content,
                    YamlDiagnosticCode.UrlNotMatchingQueryParams,
                ).map(({ title }) => title),
            ).toEqual(["Update URL to match query params in 'params'"]);
        });

        it("keeps the fragment when updating the URL and does not read it as part of a query param when updating 'params'", () => {
            const content = getYamlHttpRequestFile(
                "https://example.com?a=1&b=2#top",
                [queryParam("a", "1"), queryParam("c", "3")],
            );

            const actions = getActions(
                content,
                YamlDiagnosticCode.UrlNotMatchingQueryParams,
            );

            expect(actions.map(({ title }) => title)).toEqual([
                "Update URL to match query params in 'params'",
                "Update query params in 'params' to match URL",
            ]);
            expect(applyAction(content, actions[0])).toEqual(
                content.replace(
                    "https://example.com?a=1&b=2#top",
                    "https://example.com?a=1&c=3#top",
                ),
            );
            expect(applyAction(content, actions[1])).toEqual(
                getYamlHttpRequestFile("https://example.com?a=1&b=2#top", [
                    queryParam("a", "1"),
                    queryParam("b", "2"),
                ]),
            );
        });

        it("writes the query params before the fragment if the URL had none yet", () => {
            const content = getYamlHttpRequestFile("https://example.com#top", [
                queryParam("a", "1"),
            ]);

            const [updateUrl] = getActions(
                content,
                YamlDiagnosticCode.UrlNotMatchingQueryParams,
            );

            expect(applyAction(content, updateUrl)).toEqual(
                getYamlHttpRequestFile("https://example.com?a=1#top", [
                    queryParam("a", "1"),
                ]),
            );
        });

        it("keeps the fragment when removing the query params from the URL", () => {
            const content = getYamlHttpRequestFile(
                "https://example.com?a=1#top",
            );

            const [updateUrl] = getActions(
                content,
                YamlDiagnosticCode.UrlNotMatchingQueryParams,
            );

            expect(applyAction(content, updateUrl)).toEqual(
                getYamlHttpRequestFile("https://example.com#top"),
            );
        });

        it("does not offer to update the URL if the value of an enabled query param contains a '#'", () => {
            const content = getYamlHttpRequestFile("https://example.com?a=b", [
                queryParam("a", "b#c"),
            ]);

            const actions = getActions(
                content,
                YamlDiagnosticCode.UrlNotMatchingQueryParams,
            );

            expect(actions.map(({ title }) => title)).toEqual([
                "Update query params in 'params' to match URL",
            ]);
        });
    });

    describe("path params", () => {
        it("adds the missing path params", () => {
            const content = getYamlHttpRequestFile("/api/:id");

            const actions = getActions(
                content,
                YamlDiagnosticCode.UrlNotMatchingPathParams,
            );

            expect(actions.map(({ title }) => title)).toEqual([
                "Update path params in 'params' to match URL",
            ]);
            expect(applyAction(content, actions[0])).toEqual(
                getYamlHttpRequestFile("/api/:id", [pathParam("id", "")]),
            );
        });

        it("removes path params that are not part of the URL", () => {
            const content = getYamlHttpRequestFile("/api", [
                pathParam("id", ""),
            ]);

            const [action] = getActions(
                content,
                YamlDiagnosticCode.UrlNotMatchingPathParams,
            );

            expect(applyAction(content, action)).toEqual(
                getYamlHttpRequestFile("/api"),
            );
        });
    });

    it("offers no fixes for params in other files than request files", () => {
        const content = getYamlHttpRequestFile("/api?a=1");

        expect(
            handleCodeActionRequest({
                uri,
                fileContent: content,
                diagnostics: [
                    getDiagnostic(YamlDiagnosticCode.UrlNotMatchingQueryParams),
                ],
                fileType: BrunoFileType.FolderSettingsFile,
            }),
        ).toEqual([]);
    });

    describe("ignored oauth2 keys", () => {
        it("removes the key with its nested content for every file type with an auth", () => {
            const authLines = `    authorizationUrl: https://example.com/auth
    pkce: {}
    additionalParameters:
      authorizationRequest:
        - name: a
          value: b
    scope: read`;

            [
                {
                    fileType: BrunoFileType.FolderSettingsFile,
                    content: folderSettingsFile(authLines),
                },
                {
                    fileType: BrunoFileType.CollectionSettingsFile,
                    content: `opencollection: 1.0.0
${folderSettingsFile(authLines)}`,
                },
            ].forEach(({ fileType, content }) => {
                const diagnostics = getOAuth2Diagnostics(content, fileType);
                const actions = handleCodeActionRequest({
                    uri,
                    fileContent: content,
                    diagnostics,
                    fileType,
                });

                expect(actions.map(({ title }) => title)).toEqual([
                    "Remove key 'authorizationUrl'",
                    "Remove key 'pkce'",
                    "Remove key 'additionalParameters.authorizationRequest' and the resulting empty 'additionalParameters'",
                ]);
                expect(applyAction(content, actions[0])).toEqual(
                    content.replace(
                        "    authorizationUrl: https://example.com/auth\n",
                        "",
                    ),
                );
                expect(applyAction(content, actions[1])).toEqual(
                    content.replace("    pkce: {}\n", ""),
                );
                // The parent key is removed as well, because it would be left without a value.
                expect(applyAction(content, actions[2])).toEqual(
                    content.replace(
                        "    additionalParameters:\n      authorizationRequest:\n        - name: a\n          value: b\n",
                        "",
                    ),
                );
            });
        });

        it("links the diagnostic to the fix and leaves no new diagnostics after applying all fixes", () => {
            const content = folderSettingsFile(`    state: abc
    callbackUrl: https://example.com/callback`);
            const diagnostics = getOAuth2Diagnostics(
                content,
                BrunoFileType.FolderSettingsFile,
            );

            const actions = handleCodeActionRequest({
                uri,
                fileContent: content,
                diagnostics,
                fileType: BrunoFileType.FolderSettingsFile,
            });

            expect(actions.map((action) => action.diagnostics)).toEqual(
                diagnostics.map((diagnostic) => [diagnostic]),
            );
            const fixed = applyTextEdits(
                content,
                actions.flatMap((action) => action.edit!.changes![uri]),
            );
            expect(fixed).toEqual(folderSettingsFile("").replace("\n\n", "\n"));
            expect(
                getOAuth2Diagnostics(fixed, BrunoFileType.FolderSettingsFile),
            ).toEqual([]);
        });

        it("keeps the parent key if it has other keys", () => {
            const content = folderSettingsFile(`    additionalParameters:
      authorizationRequest:
        - name: a
          value: b
      tokenRequest:
        - name: c
          value: d`);

            const [action] = getOAuth2Actions(content);

            expect(action.title).toEqual(
                "Remove key 'additionalParameters.authorizationRequest'",
            );
            expect(applyAction(content, action)).toEqual(
                folderSettingsFile(`    additionalParameters:
      tokenRequest:
        - name: c
          value: d`),
            );
        });

        it("removes the key from a map in flow style without touching the other keys", () => {
            const content = `info:
  name: folder
  type: folder
request:
  auth: { type: oauth2, flow: client_credentials, state: x, scope: read }
`;

            const [action] = getOAuth2Actions(content);

            expect(applyAction(content, action)).toEqual(
                content.replace("state: x, ", ""),
            );
        });

        it("removes the last key of a map in flow style together with the preceding separator", () => {
            const content = `info:
  name: folder
  type: folder
request:
  auth: { type: oauth2, flow: client_credentials, scope: read, state: x }
`;

            const [action] = getOAuth2Actions(content);

            expect(applyAction(content, action)).toEqual(
                content.replace(", state: x", ""),
            );
        });

        it("removes the parent key of a nested key in flow style if it would be empty", () => {
            const content = `info:
  name: folder
  type: folder
request:
  auth:
    type: oauth2
    flow: implicit
    credentials: { clientSecret: s }
`;

            const [action] = getOAuth2Actions(content);

            expect(action.title).toEqual(
                "Remove key 'credentials.clientSecret' and the resulting empty 'credentials'",
            );
            expect(applyAction(content, action)).toEqual(
                content.replace("    credentials: { clientSecret: s }\n", ""),
            );
        });

        it("only removes the nested key from a map in flow style that has other keys", () => {
            const content = `info:
  name: folder
  type: folder
request:
  auth:
    type: oauth2
    flow: implicit
    credentials: { clientId: abc, clientSecret: s }
`;

            const [action] = getOAuth2Actions(content);

            expect(applyAction(content, action)).toEqual(
                content.replace(", clientSecret: s", ""),
            );
        });

        it("is not affected by the file being changed after the diagnostics were created", () => {
            const content = folderSettingsFile("    state: abc");
            const diagnostics = getOAuth2Diagnostics(
                content,
                BrunoFileType.FolderSettingsFile,
            );
            // The editor moves the ranges of diagnostics, but not their data.
            const changedContent = content.replace(
                "info:\n",
                "# comment\ninfo:\n",
            );
            const movedDiagnostics = diagnostics.map((diagnostic) => ({
                ...diagnostic,
                range: {
                    start: {
                        ...diagnostic.range.start,
                        line: diagnostic.range.start.line + 1,
                    },
                    end: {
                        ...diagnostic.range.end,
                        line: diagnostic.range.end.line + 1,
                    },
                },
            }));

            const [action] = handleCodeActionRequest({
                uri,
                fileContent: changedContent,
                diagnostics: movedDiagnostics,
                fileType: BrunoFileType.FolderSettingsFile,
            });

            expect(applyAction(changedContent, action)).toEqual(
                changedContent.replace("    state: abc\n", ""),
            );
        });

        it("offers no fix if the key is not found anymore or the diagnostic has no data", () => {
            const content = folderSettingsFile("    state: abc");
            const [diagnostic] = getOAuth2Diagnostics(
                content,
                BrunoFileType.FolderSettingsFile,
            );
            const outdatedRange = {
                start: { line: 100, character: 0 },
                end: { line: 100, character: 5 },
            };

            [
                { ...diagnostic, data: undefined },
                { ...diagnostic, range: { ...outdatedRange } },
            ].forEach((changed) =>
                expect(
                    handleCodeActionRequest({
                        uri,
                        fileContent: content,
                        diagnostics: [changed],
                        fileType: BrunoFileType.FolderSettingsFile,
                    }),
                ).toEqual([]),
            );
        });

        it("removes the last line of a file without a trailing line break", () => {
            const content = `info:
  name: folder
  type: folder
request:
  auth:
    type: oauth2
    flow: client_credentials
    state: abc`;
            const diagnostics = getOAuth2Diagnostics(
                content,
                BrunoFileType.FolderSettingsFile,
            );

            const [action] = handleCodeActionRequest({
                uri,
                fileContent: content,
                diagnostics,
                fileType: BrunoFileType.FolderSettingsFile,
            });

            expect(applyAction(content, action)).toEqual(
                `info:
  name: folder
  type: folder
request:
  auth:
    type: oauth2
    flow: client_credentials
`,
            );
        });
    });

    it("offers no fixes for other diagnostic codes", () => {
        expect(getActions(getYamlHttpRequestFile("/api?a=1"), "bru14")).toEqual(
            [],
        );
    });

    it("offers no fixes for diagnostics without a code", () => {
        expect(
            getActions(getYamlHttpRequestFile("/api?a=1"), undefined),
        ).toEqual([]);
    });
});

function getDiagnostic(code: Diagnostic["code"]): Diagnostic {
    return {
        message: "",
        code,
        range: {
            start: { line: 7, character: 7 },
            end: { line: 7, character: 8 },
        },
    };
}

function getActions(fileContent: string, code: Diagnostic["code"]) {
    return handleCodeActionRequest({
        uri,
        fileContent,
        diagnostics: [getDiagnostic(code)],
        fileType: BrunoFileType.RequestFile,
    });
}

function applyAction(content: string, action: CodeAction) {
    return applyTextEdits(content, action.edit!.changes![uri]);
}

function folderSettingsFile(auth: string) {
    return `info:
  name: folder
  type: folder
request:
  auth:
    type: oauth2
    flow: client_credentials
${auth}
  headers:
    - name: h
      value: v
`;
}

function getOAuth2Actions(content: string) {
    const fileType = BrunoFileType.FolderSettingsFile;

    return handleCodeActionRequest({
        uri,
        fileContent: content,
        diagnostics: getOAuth2Diagnostics(content, fileType),
        fileType,
    });
}

function getOAuth2Diagnostics(content: string, fileType: BrunoFileType) {
    return new YamlFormatDiagnosticsProvider(
        createItemProviderStub<TypedCollectionItemProvider>(
            "/collection",
            CollectionFormat.Yaml,
        ),
    ).getDiagnosticsForYamlFile(uri, content, fileType);
}
