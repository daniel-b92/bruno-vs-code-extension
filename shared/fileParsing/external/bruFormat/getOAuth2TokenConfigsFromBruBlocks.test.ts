import { describe, expect, it } from "@jest/globals";
import {
    BrunoFileType,
    RequestFileBlockName,
    TextDocumentHelper,
} from "../../..";
import { getOAuth2TokenConfigsFromBruBlocks } from "./getOAuth2TokenConfigsFromBruBlocks";
import { parseBruFile } from "./parseBruFile";

describe("getOAuth2TokenConfigsFromBruBlocks", () => {
    it("uses the value of `credentials_id`", () => {
        const configs = getConfigs(
            `auth:oauth2 {
  grant_type: client_credentials
  credentials_id: my-token
}
`,
        );

        expect(configs).toHaveLength(1);
        expect(configs[0].tokenId).toBe("my-token");
        expect(configs[0].sectionName).toBe(RequestFileBlockName.OAuth2Auth);
        expect(configs[0].range.start.line).toBe(2);
    });

    it.each([
        ["is missing", ""],
        ["is empty", "  credentials_id: \n"],
        ["is disabled", "  ~credentials_id: other\n"],
    ])("uses the default ID if `credentials_id` %s", (_, line) => {
        const configs = getConfigs(
            `auth:oauth2 {
  grant_type: password
${line}}
`,
        );

        expect(configs.map(({ tokenId }) => tokenId)).toEqual(["credentials"]);
        expect(configs[0].range.start.line).toBe(0);
    });

    it("uses the first enabled `credentials_id` if there are duplicates", () => {
        const configs = getConfigs(
            `auth:oauth2 {
  grant_type: implicit
  ~credentials_id: disabled
  credentials_id: first
  credentials_id: second
}
`,
        );

        expect(configs.map(({ tokenId }) => tokenId)).toEqual(["first"]);
    });

    it.each([
        ["is missing", ""],
        ["is unknown", "  grant_type: unknown\n"],
        ["is disabled", "  ~grant_type: password\n"],
    ])("ignores blocks whose `grant_type` %s", (_, line) => {
        expect(
            getConfigs(`auth:oauth2 {
${line}  credentials_id: x
}
`),
        ).toEqual([]);
    });

    it("returns the configs of several blocks and ignores other blocks", () => {
        const configs = getConfigs(
            `auth:bearer {
  token: abc
}

auth:oauth2 {
  grant_type: authorization_code
  credentials_id: a
}

auth:oauth2 {
  grant_type: client_credentials
  credentials_id: b
}
`,
        );

        expect(configs.map(({ tokenId }) => tokenId)).toEqual(["a", "b"]);
    });
});

function getConfigs(content: string) {
    return getOAuth2TokenConfigsFromBruBlocks(
        parseBruFile(new TextDocumentHelper(content), BrunoFileType.RequestFile)
            .blocks,
    );
}
