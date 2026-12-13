import { describe, expect, it } from "@jest/globals";
import {
    BrunoFileType,
    CollectionFormat,
    getParsedFileData,
    Position,
    Range,
} from "@global_shared";
import { AdditionalCollectionData } from ".";
import { getAdditionalCollectionDataProvider } from "./helpersProvider";

describe("additional collection data provider", () => {
    const {
        isAdditionalDataOutdated,
        callbacksForItemsRequiringFullParsing: { getData },
    } = getAdditionalCollectionDataProvider();

    it("reports the data as up to date, if nothing changed", () => {
        expect(
            isAdditionalDataOutdated(createData("a", 1), createData("a", 1)),
        ).toBe(false);
    });

    it.each([
        ["the token ID", createData("a", 1), createData("b", 1)],
        ["the range of the token ID", createData("a", 1), createData("a", 2)],
        ["a removed token config", createData("a", 1), createData()],
        ["an added token config", createData(), createData("a", 1)],
        ["an added file", undefined, createData("a", 1)],
    ])("reports the data as outdated, if %s changed", (_, oldData, newData) => {
        expect(isAdditionalDataOutdated(oldData, newData)).toBe(true);
    });

    it("stores the auth of a settings file", () => {
        expect(getData(parseFolderSettings("bearer", "abc"))?.auth).toEqual(
            expect.objectContaining({
                mode: "bearer",
                fields: [{ key: "token", value: "abc" }],
            }),
        );
    });

    it("reports the data as up to date, if the auth didn't change", () => {
        expect(
            isAdditionalDataOutdated(
                getData(parseFolderSettings("bearer", "abc")),
                getData(parseFolderSettings("bearer", "abc")),
            ),
        ).toBe(false);
    });

    it.each([
        ["the mode", parseFolderSettings("basic", "abc")],
        ["the value of a field", parseFolderSettings("bearer", "xyz")],
        ["the line of the mode", parseFolderSettings("bearer", "abc", "\n")],
        ["a removed auth", getParsedFileData("", ...folderSettingsType())],
    ])("reports the data as outdated, if %s changed", (_, newParsedData) => {
        expect(
            isAdditionalDataOutdated(
                getData(parseFolderSettings("bearer", "abc")),
                getData(newParsedData),
            ),
        ).toBe(true);
    });
});

function createData(tokenId?: string, line?: number): AdditionalCollectionData {
    return {
        variableReferences: [],
        oAuth2TokenConfigs:
            tokenId != undefined && line != undefined
                ? [
                      {
                          tokenId,
                          sectionName: "auth:oauth2",
                          range: new Range(
                              new Position(line, 0),
                              new Position(line, 3),
                          ),
                      },
                  ]
                : [],
    };
}

function parseFolderSettings(mode: string, token: string, prefix = "") {
    return getParsedFileData(
        `${prefix}auth {
  mode: ${mode}
}

auth:${mode} {
  token: ${token}
}
`,
        ...folderSettingsType(),
    );
}

function folderSettingsType() {
    return [BrunoFileType.FolderSettingsFile, CollectionFormat.Bru] as const;
}
