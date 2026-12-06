import { describe, it, expect, jest } from "@jest/globals";
import { join } from "path";
import {
    AdditionalCollectionComplexDataProvider,
    AdditionalCollectionDataProviderType,
    AdditionalCollectionSimpleDataProvider,
    BrunoFileType,
    BrunoVariableType,
    CollectionDirectory,
    CollectionFormat,
    NonBrunoSpecificItemType,
    ParsedFileDataForComplexProvider,
    VariableScopeSectionKind,
} from "../..";
import { useTemporaryDirectories } from "../../_testingUtils";
import { getAdditionalCollectionData } from "./getAdditionalCollectionData";

describe("getAdditionalCollectionData", () => {
    const createTemporaryDirectory = useTemporaryDirectories();

    describe("for the Yaml format", () => {
        const settingsFileContent = `request:
  headers:
    - name: a
      value: "{{fromSettings}}"
`;

        it.each([
            { description: "folder", isCollectionRoot: false },
            { description: "collection root", isCollectionRoot: true },
        ])(
            "parses the settings file of a $description directory",
            async ({ isCollectionRoot }) => {
                const directory = await createTemporaryDirectory({
                    "folder.yml": settingsFileContent,
                });

                const result = await getAdditionalCollectionData(
                    new CollectionDirectory(directory),
                    createProvider(join(directory, "folder.yml")),
                    isCollectionRoot,
                    false,
                    CollectionFormat.Yaml,
                );

                expect(result).toEqual([
                    expect.objectContaining({
                        kind: VariableScopeSectionKind.Request,
                        variableReferences: [
                            expect.objectContaining({
                                variableName: "fromSettings",
                            }),
                        ],
                    }),
                ]);
            },
        );

        it("passes no sections to the callback, when the settings file does not exist", async () => {
            const directory = await createTemporaryDirectory();

            const result = await getAdditionalCollectionData(
                new CollectionDirectory(directory),
                createProvider(join(directory, "folder.yml")),
                false,
                false,
                CollectionFormat.Yaml,
            );

            expect(result).toBeUndefined();
        });
    });

    describe("for the Bru format", () => {
        it("parses the settings file of a directory", async () => {
            const directory = await createTemporaryDirectory({
                "folder.bru": `headers {\n  a: {{fromSettings}}\n}\n`,
            });

            const result = await getAdditionalCollectionData(
                new CollectionDirectory(directory),
                createProvider(join(directory, "folder.bru")),
                false,
                false,
                CollectionFormat.Bru,
            );

            expect(result).toEqual([
                expect.objectContaining({
                    kind: VariableScopeSectionKind.Request,
                    variableReferences: [
                        expect.objectContaining({
                            variableName: "fromSettings",
                        }),
                    ],
                }),
            ]);
        });

        it.each([
            {
                description: "folder",
                isCollectionRoot: false,
                fileName: "folder.bru",
                variableType: BrunoVariableType.Folder,
            },
            {
                description: "collection root",
                isCollectionRoot: true,
                fileName: "collection.bru",
                variableType: BrunoVariableType.Collection,
            },
        ])(
            "determines the variables of the settings file of a $description directory as $variableType variables",
            async ({ isCollectionRoot, fileName, variableType }) => {
                const directory = await createTemporaryDirectory({
                    [fileName]: `vars:pre-request {\n  tenant: acme\n}\n`,
                });

                const result = await getAdditionalCollectionData(
                    new CollectionDirectory(directory),
                    createProvider(join(directory, fileName)),
                    isCollectionRoot,
                    false,
                    CollectionFormat.Bru,
                );

                expect(result).toEqual([
                    expect.objectContaining({
                        kind: VariableScopeSectionKind.PreRequestVars,
                        variableReferences: [
                            expect.objectContaining({
                                variableName: "tenant",
                                variableType,
                            }),
                        ],
                    }),
                ]);
            },
        );
    });

    describe("OAuth2 token configs", () => {
        it("are parsed from the settings file of a Bru directory", async () => {
            const directory = await createTemporaryDirectory({
                "collection.bru": `auth:oauth2 {\n  grant_type: implicit\n  credentials_id: abc\n}\n`,
            });

            const result = await getAdditionalCollectionData(
                new CollectionDirectory(directory),
                createTokenConfigProvider(join(directory, "collection.bru")),
                true,
                false,
                CollectionFormat.Bru,
            );

            expect(result).toMatchObject([
                { tokenId: "abc", sectionName: "auth:oauth2" },
            ]);
        });

        it("are parsed from the settings file of a Yaml directory", async () => {
            const directory = await createTemporaryDirectory({
                "folder.yml": `request:\n  auth:\n    type: oauth2\n    flow: implicit\n    tokenConfig:\n      id: abc\n`,
            });

            const result = await getAdditionalCollectionData(
                new CollectionDirectory(directory),
                createTokenConfigProvider(join(directory, "folder.yml")),
                false,
                false,
                CollectionFormat.Yaml,
            );

            expect(result).toMatchObject([
                { tokenId: "abc", sectionName: "request.auth" },
            ]);
        });
    });

    it("passes the root information to the callback of a simple provider", async () => {
        const item = new CollectionDirectory("/collection");
        const callback =
            jest.fn<
                AdditionalCollectionSimpleDataProvider<undefined>["callback"]
            >();

        await getAdditionalCollectionData(
            item,
            {
                paramType:
                    AdditionalCollectionDataProviderType.SimpleCollectionItem,
                callback,
                isAdditionalDataOutdated: () => false,
            },
            false,
            true,
            CollectionFormat.Bru,
        );

        expect(callback).toHaveBeenCalledWith(item, false, true);
    });
});

/** The provider just returns the parsed sections (or `undefined`, if no file could be parsed). */
function createProvider(
    filePathForParsing: string,
): AdditionalCollectionComplexDataProvider<
    ParsedFileDataForComplexProvider["sections"] | undefined
> {
    return {
        paramType:
            AdditionalCollectionDataProviderType.WithAdditionalFullParsing,
        itemTypesRequiringFullFileParsing: [
            NonBrunoSpecificItemType.Directory,
            BrunoFileType.RequestFile,
        ],
        callbacksForItemsRequiringFullParsing: {
            getFilePathForParsing: () => filePathForParsing,
            getData: (parsedFile) => parsedFile?.sections,
        },
        callbackForOtherItems: () => undefined,
        isAdditionalDataOutdated: () => true,
    };
}

function createTokenConfigProvider(
    filePathForParsing: string,
): AdditionalCollectionComplexDataProvider<
    ParsedFileDataForComplexProvider["oAuth2TokenConfigs"] | undefined
> {
    return {
        ...createProvider(filePathForParsing),
        callbacksForItemsRequiringFullParsing: {
            getFilePathForParsing: () => filePathForParsing,
            getData: (parsedFile) => parsedFile?.oAuth2TokenConfigs,
        },
    } as AdditionalCollectionComplexDataProvider<
        ParsedFileDataForComplexProvider["oAuth2TokenConfigs"] | undefined
    >;
}
