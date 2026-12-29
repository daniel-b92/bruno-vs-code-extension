import { describe, expect, it, jest } from "@jest/globals";
import {
    BrunoFileType,
    CollectionFormat,
    getParsedFileData,
    Position,
    Range,
    VariableScopeSectionKind,
} from "@global_shared";
import {
    minimalBrunoJson,
    useTemporaryDirectories,
} from "@global_shared/_testingUtils";
import { join } from "path";
import { AdditionalCollectionData } from ".";
import {
    getAdditionalCollectionDataProvider,
    HelpersProvider,
} from "./helpersProvider";

describe("HelpersProvider", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    it("reports conflicting collection root files", async () => {
        const workspace = await createTemporaryDirectory({
            "collection/bruno.json": minimalBrunoJson,
            // Without a `.bru` file, the `bruno.json` would be ignored.
            "collection/request.bru":
                "meta {\n  name: request\n  type: http\n  seq: 1\n}\n",
            "collection/opencollection.yml":
                "opencollection: 1.0.0\ninfo:\n  name: collection\n",
        });
        const onConflicts = jest.fn();
        const helpersProvider = new HelpersProvider(
            [workspace],
            (load) => load(),
            onConflicts,
        );

        await helpersProvider.getItemProvider().ensureCacheIsLoaded();
        helpersProvider.dispose();

        const rootFiles = ["bruno.json", "opencollection.yml"].map((name) =>
            join(workspace, "collection", name),
        );
        expect(onConflicts).toHaveBeenCalledWith([
            {
                rootFilePath: rootFiles[0],
                conflictingFilePaths: [rootFiles[1]],
            },
            {
                rootFilePath: rootFiles[1],
                conflictingFilePaths: [rootFiles[0]],
            },
        ]);
    });
});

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

    it("stores the section of a variable reference of a settings file", () => {
        expect(
            getData(
                parseFolderSettingsWithVariableReference("script:pre-request"),
            )?.variableReferences,
        ).toEqual([
            expect.objectContaining({
                reference: expect.objectContaining({ variableName: "x" }),
                sectionKind: VariableScopeSectionKind.PreRequestScript,
                sectionName: "script:pre-request",
            }),
        ]);
    });

    it("reports the data as up to date, if the section of a variable reference didn't change", () => {
        expect(
            isAdditionalDataOutdated(
                getData(
                    parseFolderSettingsWithVariableReference(
                        "script:pre-request",
                    ),
                ),
                getData(
                    parseFolderSettingsWithVariableReference(
                        "script:pre-request",
                    ),
                ),
            ),
        ).toBe(false);
    });

    it("reports the data as outdated, if only the section of a variable reference changed", () => {
        expect(
            isAdditionalDataOutdated(
                getData(
                    parseFolderSettingsWithVariableReference(
                        "script:pre-request",
                    ),
                ),
                getData(
                    parseFolderSettingsWithVariableReference(
                        "script:post-response",
                    ),
                ),
            ),
        ).toBe(true);
    });

    it.each([
        ["kind", { sectionKind: VariableScopeSectionKind.PostResponseScript }],
        ["name", { sectionName: "script:post-response" }],
    ] as [
        string,
        Partial<{
            sectionKind: VariableScopeSectionKind;
            sectionName: string;
        }>,
    ][])(
        "reports the data as outdated, if only the section %s of a variable reference changed",
        (_, sectionChange) => {
            const oldData = getData(
                parseFolderSettingsWithVariableReference("script:pre-request"),
            );
            const newData = oldData && {
                ...oldData,
                variableReferences: oldData.variableReferences.map(
                    (reference) => ({ ...reference, ...sectionChange }),
                ),
            };

            expect(isAdditionalDataOutdated(oldData, newData)).toBe(true);
        },
    );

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

    it("reports the data as outdated, if only the section of a token config changed", () => {
        const oldData = createData("a", 1);
        const newData = oldData && {
            ...oldData,
            oAuth2TokenConfigs: oldData.oAuth2TokenConfigs.map((config) => ({
                ...config,
                sectionName: "auth",
            })),
        };

        expect(isAdditionalDataOutdated(oldData, newData)).toBe(true);
    });

    it("reports the data as up to date, if the variable references didn't change", () => {
        const code = `bru.getVar("x"); bru.setVar("y", 1);`;

        expect(
            isAdditionalDataOutdated(
                getData(parseFolderSettingsWithScript(code)),
                getData(parseFolderSettingsWithScript(code)),
            ),
        ).toBe(false);
    });

    // Apart from the added and removed references, only the described property of a reference differs.
    it.each([
        ["the name", `bru.getVar("x")`, `bru.getVar("y")`],
        ["the range", `bru.getVar("x")`, ` bru.getVar("x")`],
        ["the reference type", `bru.getVar("x")`, `bru.setVar("x")`],
        ["the variable type", `   bru.getVar("x")`, `bru.getEnvVar("x")`],
        [
            "the name of one of several references",
            `bru.getVar("x"); bru.getVar("y")`,
            `bru.getVar("x"); bru.getVar("z")`,
        ],
        [
            "an added reference",
            `bru.getVar("x");`,
            `bru.getVar("x"); bru.getVar("y")`,
        ],
        [
            "a removed reference",
            `bru.getVar("x"); bru.getVar("y")`,
            `bru.getVar("x");`,
        ],
    ])(
        "reports the data as outdated, if %s changed in a script",
        (_, oldCode, newCode) => {
            expect(
                isAdditionalDataOutdated(
                    getData(parseFolderSettingsWithScript(oldCode)),
                    getData(parseFolderSettingsWithScript(newCode)),
                ),
            ).toBe(true);
        },
    );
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

function parseFolderSettingsWithVariableReference(sectionName: string) {
    return getParsedFileData(
        `${sectionName} {
  bru.setVar("x", 1);
}
`,
        ...folderSettingsType(),
    );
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

function parseFolderSettingsWithScript(code: string) {
    return getParsedFileData(
        `script:pre-request {
  ${code}
}
`,
        ...folderSettingsType(),
    );
}
