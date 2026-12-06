import { describe, expect, it } from "@jest/globals";
import { Position, Range } from "@global_shared";
import { AdditionalCollectionData } from ".";
import { getAdditionalCollectionDataProvider } from "./helpersProvider";

describe("additional collection data provider", () => {
    const { isAdditionalDataOutdated } = getAdditionalCollectionDataProvider();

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
