import { describe, expect, it } from "@jest/globals";
import {
    BrunoFileType,
    ItemType,
    Position,
    Range,
    TextDocumentHelper,
} from "../../..";
import { getAuthDefinitionFromBruBlocks } from "./getAuthDefinitionFromBruBlocks";
import { parseBruFile } from "./parseBruFile";

describe("getAuthDefinitionFromBruBlocks", () => {
    it.each([
        BrunoFileType.FolderSettingsFile,
        BrunoFileType.CollectionSettingsFile,
    ])(
        "reads the mode, its range and the fields from a file of type %s",
        (itemType) => {
            const auth = getAuth(
                `auth {
  mode: bearer
}

auth:bearer {
  token: {{accessToken}}
}
`,
                itemType,
            );

            expect(auth).toEqual({
                mode: "bearer",
                range: new Range(new Position(1, 8), new Position(1, 14)),
                fields: [{ key: "token", value: "{{accessToken}}" }],
            });
        },
    );

    it("returns nothing for a file without an `auth` block", () => {
        expect(getAuth("auth:bearer {\n  token: abc\n}\n")).toBeUndefined();
    });

    it("returns nothing for a request file", () => {
        expect(
            getAuth("auth {\n  mode: none\n}\n", BrunoFileType.RequestFile),
        ).toBeUndefined();
    });

    it.each([
        ["without a `mode`", ""],
        ["with a disabled `mode`", "  ~mode: bearer\n"],
        ["with an empty `mode`", "  mode: \n"],
    ])("uses the mode `none` for a block %s", (_, line) => {
        expect(getAuth(`auth {\n${line}}\n`)).toEqual({
            mode: "none",
            fields: [],
        });
    });

    it("reads the auth of blocks with empty and invalid lines", () => {
        const auth = getAuth(
            `auth {

  mode: bearer
}

auth:bearer {
  invalid line

  token: abc
}
`,
        );

        expect(auth).toMatchObject({
            mode: "bearer",
            fields: [{ key: "token", value: "abc" }],
        });
    });

    it.each(["none", "inherit"])("reads the mode `%s`", (mode) => {
        expect(getAuth(`auth {\n  mode: ${mode}\n}\n`)).toMatchObject({
            mode,
            fields: [],
        });
    });

    it("keeps a mode with a typo and has no fields for it", () => {
        expect(
            getAuth(`auth {
  mode: bearr
}

auth:bearer {
  token: abc
}
`),
        ).toMatchObject({ mode: "bearr", fields: [] });
    });

    it("leaves out disabled and empty fields, and the fields of other auth blocks", () => {
        const auth = getAuth(
            `auth {
  mode: basic
}

auth:bearer {
  token: abc
}

auth:basic {
  username: user
  ~password: secret
  domain: 
}
`,
        );

        expect(auth?.fields).toEqual([{ key: "username", value: "user" }]);
    });

    it("uses the first block of the mode if there are duplicates", () => {
        const auth = getAuth(
            `auth {
  mode: bearer
}

auth:bearer {
  token: first
}

auth:bearer {
  token: second
}
`,
        );

        expect(auth?.fields).toEqual([{ key: "token", value: "first" }]);
    });
});

function getAuth(
    content: string,
    itemType: ItemType = BrunoFileType.FolderSettingsFile,
) {
    return getAuthDefinitionFromBruBlocks(
        parseBruFile(new TextDocumentHelper(content), itemType).blocks,
        itemType,
    );
}
