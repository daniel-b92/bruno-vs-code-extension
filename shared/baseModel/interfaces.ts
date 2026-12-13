import {
    AuthDefinition,
    BrunoEnvironmentFile,
    DotEnvKey,
    OAuth2TokenConfig,
    VariableScopeSection,
} from "..";

export enum CollectionFormat {
    Bru = "Bru",
    Yaml = "Yaml",
}

/** A `.env` file (in a collection root directory or the folder of a Bruno workspace). Only the keys are stored, never the values. */
export interface ProcessEnvFile {
    path: string;
    variables: DotEnvKey[];
}

/**
 * A Bruno workspace (the folder with a `workspace.yml`, not the VS Code workspace) with the data that is shared by its collections.
 */
export interface ReadonlyBrunoWorkspace {
    getRootDirectory: () => string;
    /** The `info.name` of the workspace, or the name of its folder as a fallback. */
    getName: () => string;
    getCollectionRootDirectories: () => string[];
    /** The global environments (`environments/<name>.yml` in the workspace folder). */
    getEnvironments: () => {
        item: BrunoEnvironmentFile;
        environmentName: string;
    }[];
    getEnvironmentInheritanceChain: (environmentName: string) => string[];
    /** The `.env` file in the workspace folder. */
    getProcessEnvFile: () => ProcessEnvFile | undefined;
}

export type EnvironmentSource = Pick<
    ReadonlyBrunoWorkspace,
    "getEnvironments" | "getEnvironmentInheritanceChain"
>;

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
    /** The Bruno workspace that lists the collection in its `workspace.yml` (if there is one). */
    getBrunoWorkspace: () => ReadonlyBrunoWorkspace | undefined;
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
    oAuth2TokenConfigs: OAuth2TokenConfig[];
    /** The auth that is defined in a folder or collection settings file. */
    auth?: AuthDefinition;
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
