import { describe, expect, it } from "@jest/globals";
import { BrunoFileType, ItemType, TextDocumentHelper } from "../../..";
import { getOAuth2TokenConfigsFromYamlFile } from "./getOAuth2TokenConfigsFromYamlFile";

describe("getOAuth2TokenConfigsFromYamlFile", () => {
    it("reads the token ID of the auth of a http request", () => {
        const configs = getConfigs(
            BrunoFileType.RequestFile,
            `info:
  name: test
http:
  method: GET
  url: https://example.com
  auth:
    type: oauth2
    flow: client_credentials
    tokenConfig:
      id: my-token
`,
        );

        expect(configs).toHaveLength(1);
        expect(configs[0]).toMatchObject({
            tokenId: "my-token",
            sectionName: "http.auth",
        });
        expect(configs[0].range.start.line).toBe(9);
        expect(configs[0].range.start.character).toBe(10);
        expect(configs[0].range.end.character).toBe(18);
    });

    it.each(["graphql", "websocket"])(
        "reads the token ID of the auth of a %s request",
        (type) => {
            const configs = getConfigs(
                BrunoFileType.RequestFile,
                `${type}:
  auth:
    type: oauth2
    flow: implicit
    tokenConfig:
      id: "quoted"
`,
            );

            expect(configs).toMatchObject([
                { tokenId: "quoted", sectionName: `${type}.auth` },
            ]);
        },
    );

    it.each([
        BrunoFileType.FolderSettingsFile,
        BrunoFileType.CollectionSettingsFile,
    ])(
        "reads the token ID of the auth in the settings file of type %s",
        (itemType) => {
            const configs = getConfigs(
                itemType,
                `request:
  auth:
    type: oauth2
    flow: authorization_code
    tokenConfig:
      id: shared
`,
            );

            expect(configs).toMatchObject([
                { tokenId: "shared", sectionName: "request.auth" },
            ]);
        },
    );

    it.each([
        ["`tokenConfig` is missing", ""],
        [
            "`tokenConfig.id` is missing",
            "    tokenConfig:\n      source: id_token\n",
        ],
        ["`tokenConfig.id` is empty", '    tokenConfig:\n      id: ""\n'],
        [
            "`tokenConfig.id` is not a string",
            "    tokenConfig:\n      id: 12\n",
        ],
    ])("ignores the auth if %s", (_, tokenConfig) => {
        expect(
            getConfigs(
                BrunoFileType.RequestFile,
                `http:
  auth:
    type: oauth2
    flow: client_credentials
${tokenConfig}`,
            ),
        ).toEqual([]);
    });

    it.each([
        ["another type", "type: bearer\n    flow: client_credentials"],
        ["a missing flow", "type: oauth2"],
        ["an unknown flow", "type: oauth2\n    flow: unknown"],
    ])("ignores an auth with %s", (_, typeAndFlow) => {
        expect(
            getConfigs(
                BrunoFileType.RequestFile,
                `http:
  auth:
    ${typeAndFlow}
    tokenConfig:
      id: x
`,
            ),
        ).toEqual([]);
    });

    it("uses the token ID as is, since Bruno doesn't trim it", () => {
        const configs = getConfigs(
            BrunoFileType.RequestFile,
            `http:
  auth:
    type: oauth2
    flow: client_credentials
    tokenConfig:
      id: " my-id "
`,
        );

        expect(configs).toMatchObject([{ tokenId: " my-id " }]);
    });

    it("ignores inherited auth and unsupported item types", () => {
        expect(
            getConfigs(BrunoFileType.RequestFile, "http:\n  auth: inherit\n"),
        ).toEqual([]);
        expect(
            getConfigs(
                BrunoFileType.EnvironmentFile,
                "request:\n  auth:\n    type: oauth2\n    flow: implicit\n    tokenConfig:\n      id: x\n",
            ),
        ).toEqual([]);
    });

    it("tolerates syntax errors", () => {
        const configs = getConfigs(
            BrunoFileType.RequestFile,
            `http:
  auth:
    type: oauth2
    flow: implicit
    tokenConfig:
      id: abc
  headers: [
`,
        );

        expect(configs.map(({ tokenId }) => tokenId)).toEqual(["abc"]);
    });
});

function getConfigs(itemType: ItemType, content: string) {
    return getOAuth2TokenConfigsFromYamlFile(
        new TextDocumentHelper(content),
        itemType,
    );
}
