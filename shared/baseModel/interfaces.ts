import { BrunoEnvironmentFile, DotEnvKey, VariableScopeSection } from "..";

export enum CollectionFormat {
    Bru = "Bru",
    Yaml = "Yaml",
}

/** The `.env` file in the collection root directory. Only the keys are stored, never the values. */
export interface ProcessEnvFile {
    path: string;
    variables: DotEnvKey[];
}

export interface ReadyOnlyCollection<T> {
    getRootDirectory: () => string;
    getFormat: () => CollectionFormat;
    isRootDirectory: (path: string) => boolean;
    getCommonAncestorData: (...paths: string[]) => CollectionData<T>[];
    getStoredDataForPath: (path: string) => CollectionData<T> | undefined;
    getAllStoredDataForCollection: () => CollectionData<T>[];
    getEnvironments: () => {
        item: BrunoEnvironmentFile;
        environmentName: string;
    }[];
    getEnvironmentInheritanceChain: (environmentName: string) => string[];
    getEnvironmentsExtending: (environmentName: string) => string[];
    getAdditionalContextRoots: () => string[];
    getProcessEnvFile: () => ProcessEnvFile | undefined;
}

export interface CollectionItemWithSequence extends CollectionItem {
    getSequence: () => number | undefined;
}

export interface CollectionItemWithTags extends CollectionItem {
    getTags: () => string[] | undefined;
}

export interface CollectionItem {
    getPath: () => string;
    isFile: () => boolean;
    getItemType: () => ItemType;
}

export enum AdditionalCollectionDataProviderType {
    SimpleCollectionItem = 1,
    WithAdditionalFullParsing = 2,
}

export type AdditionalCollectionDataProvider<T> =
    | AdditionalCollectionSimpleDataProvider<T>
    | AdditionalCollectionComplexDataProvider<T>;

export interface AdditionalCollectionSimpleDataProvider<T> {
    paramType: AdditionalCollectionDataProviderType.SimpleCollectionItem;
    callback: (
        item: CollectionItem,
        isCollectionRoot: boolean,
        isCollectionRootFile: boolean,
    ) => T;
    isAdditionalDataOutdated: (oldData: T, newData: T) => boolean;
}

export interface AdditionalCollectionComplexDataProvider<T> {
    paramType: AdditionalCollectionDataProviderType.WithAdditionalFullParsing;
    itemTypesRequiringFullFileParsing: ItemType[];
    callbacksForItemsRequiringFullParsing: {
        getFilePathForParsing: (item: CollectionItem) => string | undefined;
        getData: (parsedFile?: ParsedFileDataForComplexProvider) => T;
    };
    callbackForOtherItems: (item: CollectionItem) => T;
    isAdditionalDataOutdated: (oldData: T, newData: T) => boolean;
}

export interface ParsedFileDataForComplexProvider {
    sections: VariableScopeSection[];
}

export type CollectionData<T> = {
    item: CollectionItem;
    additionalData: T;
};

export type ItemType = BrunoFileType | NonBrunoSpecificItemType;

export enum NonBrunoSpecificItemType {
    OtherFileType = "OtherFileType",
    Directory = "Directory",
}

export enum BrunoFileType {
    RequestFile = "RequestFile",
    FolderSettingsFile = "FolderSettingsFile",
    CollectionSettingsFile = "CollectionSettingsFile",
    EnvironmentFile = "EnvironmentFile",
    AppFile = "AppFile",
}
