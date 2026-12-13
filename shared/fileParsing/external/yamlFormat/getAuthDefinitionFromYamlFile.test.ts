import { describe, expect, it } from "@jest/globals";
import {
    BrunoFileType,
    ItemType,
    Position,
    Range,
    TextDocumentHelper,
} from "../../..";
import { getAuthDefinitionFromYamlFile } from "./getAuthDefinitionFromYamlFile";

describe("getAuthDefinitionFromYamlFile", () => {
    it.each([
        BrunoFileType.FolderSettingsFile,
        BrunoFileType.CollectionSettingsFile,
    ])(
        "reads the mode, its range and the fields from a file of type %s",
        (itemType) => {
            const auth = getAuth(
                `request:
  auth:
    type: bearer
    token: "{{accessToken}}"
`,
                itemType,
            );

            expect(auth).toEqual({
                mode: "bearer",
                range: new Range(new Position(2, 10), new Position(2, 16)),
                fields: [{ key: "token", value: "{{accessToken}}" }],
            });
        },
    );

    it("returns nothing for a request file", () => {
        expect(
            getAuth("http:\n  auth: inherit\n", BrunoFileType.RequestFile),
        ).toBeUndefined();
    });

    it.each([
        ["is empty", ""],
        ["has no `request`", "info:\n  name: test\n"],
        ["has no `request.auth`", "request:\n  headers: []\n"],
    ])("uses the mode `none` if the file %s", (_, content) => {
        expect(getAuth(content)).toEqual({ mode: "none", fields: [] });
    });

    it.each([
        ["inherit", "inherit"],
        ["none", "none"],
        ["bearer", "none"],
    ])("reads the scalar auth `%s` as mode `%s`", (value, mode) => {
        expect(getAuth(`request:\n  auth: ${value}\n`)).toEqual({
            mode,
            range: new Range(
                new Position(1, 8),
                new Position(1, 8 + value.length),
            ),
            fields: [],
        });
    });

    it.each([
        ["a missing `type`", "token: abc"],
        ["an unknown `type`", "type: bearr\n    token: abc"],
    ])("uses the mode `none` for an auth map with %s", (_, map) => {
        expect(getAuth(`request:\n  auth:\n    ${map}\n`)).toMatchObject({
            mode: "none",
            fields: [],
        });
    });

    it("uses dotted keys for nested maps and leaves out sequences and empty values", () => {
        const auth = getAuth(
            `request:
  auth:
    type: oauth2
    flow: client_credentials
    scope: ""
    state:
    refreshTokenUrl: ~
    credentials:
      clientId: 007
      clientSecret: '{{secret}}'
    settings:
      autoFetchToken: true
    additionalParameters:
      accessTokenRequest:
        - name: audience
          value: api
`,
        );

        expect(auth?.fields).toEqual([
            { key: "flow", value: "client_credentials" },
            { key: "credentials.clientId", value: "007" },
            { key: "credentials.clientSecret", value: "{{secret}}" },
            { key: "settings.autoFetchToken", value: "true" },
        ]);
    });

    it("tolerates syntax errors", () => {
        const auth = getAuth(
            `request:
  auth:
    type: bearer
    token: abc
  headers: [
`,
        );

        expect(auth).toMatchObject({
            mode: "bearer",
            fields: [{ key: "token", value: "abc" }],
        });
    });
});

function getAuth(
    content: string,
    itemType: ItemType = BrunoFileType.FolderSettingsFile,
) {
    return getAuthDefinitionFromYamlFile(
        new TextDocumentHelper(content),
        itemType,
    );
}
