import { BrunoWorkspace } from "../baseModel/brunoWorkspace";
import { Collection } from "../baseModel/collection";
import { CollectionFormat, CollectionItem } from "../baseModel/interfaces";
import { getParsedFileData } from "../fileParsing/external/shared/getParsedFileData";
import { getFileExtensionForFormat } from "../fileSystem/util/collectionFormatFileNames";
import { normalizePath } from "../fileSystem/util/normalizeDirectoryPath";
import { getItemTypeForParsing } from "../fileSystemCache/internal/getAdditionalCollectionData";
import { CollectionDirectory } from "../baseModel/collectionDirectory";
import { BrunoEnvironmentFile } from "../baseModel/files/brunoEnvironmentFile";
import { getDummyRange } from "./documentTestUtils";
import { absolutePath } from "./pathTestUtils";
import { join } from "path";

export interface CollectionOptions {
    /** If set, the collection has a `.env` file in its root directory with these keys. */
    processEnvKeys?: string[];
    /** The Bruno workspace that lists the collection, see `createBrunoWorkspace`. */
    brunoWorkspace?: BrunoWorkspace;
}

export interface EnvironmentFileOptions {
    name: string;
    extends?: string;
    /** The value is kept even for secret variables (although the real files never provide one), so that tests can check that it is never shown. */
    variables?: { key: string; value?: string; secret?: boolean }[];
}

export interface BrunoWorkspaceOptions {
    rootDirectory?: string;
    /** Without a name, the name of the root directory is used. */
    name?: string;
    globalEnvironments?: EnvironmentFileOptions[];
    /** If set, the workspace has a `.env` file in its root directory with these keys. */
    processEnvKeys?: string[];
}

/** Creates an environment file in the `environments` folder of the given root directory (of a collection or a Bruno workspace). */
export function createEnvironmentFile(
    { name, extends: extendsName, variables = [] }: EnvironmentFileOptions,
    format: CollectionFormat,
    rootDirectory = absolutePath("collection"),
) {
    return new BrunoEnvironmentFile(
        join(
            rootDirectory,
            "environments",
            `${name}${getFileExtensionForFormat(format)}`,
        ),
        variables.map(({ key, value, secret }) => ({
            key,
            value: value ?? "",
            keyRange: getDummyRange(),
            valueRange: getDummyRange(),
            ...(secret ? { secret: true as const } : {}),
        })),
        extendsName,
    );
}

/** Creates a Bruno workspace (not the VS Code workspace) with global environments. Pass it as option to the collection helpers to link it to the collection. */
export function createBrunoWorkspace({
    rootDirectory = absolutePath("workspace"),
    name,
    globalEnvironments = [],
    processEnvKeys,
}: BrunoWorkspaceOptions = {}) {
    const workspace = new BrunoWorkspace(rootDirectory, name);

    if (processEnvKeys) {
        workspace.setProcessEnvFile({
            path: join(rootDirectory, ".env"),
            variables: processEnvKeys.map((key) => ({
                key,
                keyRange: getDummyRange(),
            })),
        });
    }

    for (const environment of globalEnvironments) {
        workspace.setEnvironment(
            createEnvironmentFile(
                environment,
                CollectionFormat.Yaml,
                rootDirectory,
            ),
        );
    }

    return workspace;
}

export function createCollectionWithEnvironments(
    environments: EnvironmentFileOptions[],
    format: CollectionFormat,
    rootDirectory = absolutePath("collection"),
    { processEnvKeys, brunoWorkspace }: CollectionOptions = {},
) {
    // Tests can store arbitrary additional data in the items.
    const collection = new Collection<any>(
        new CollectionDirectory(rootDirectory),
        undefined,
        [],
        format,
    );

    if (processEnvKeys) {
        collection.setProcessEnvFile({
            path: join(rootDirectory, ".env"),
            variables: processEnvKeys.map((key) => ({
                key,
                keyRange: getDummyRange(),
            })),
        });
    }

    collection.setBrunoWorkspace(brunoWorkspace);

    for (const environment of environments) {
        collection.addItem({
            item: createEnvironmentFile(environment, format, rootDirectory),
            additionalData: undefined,
        });
    }

    return collection;
}

/**
 * Creates a stub of an item provider, that resolves every path to the same collection (which is also the only registered one).
 * Without a given collection, an empty one is used.
 * The provider type is specific to each package, so it has to be passed as type argument.
 */
export function createItemProviderStub<TProvider>(
    rootDirectory: string,
    format: CollectionFormat,
    collection = createCollectionWithEnvironments([], format, rootDirectory),
) {
    return {
        getAncestorCollectionForPath: () => collection,
        getRegisteredCollections: () => [collection],
    } as unknown as TProvider;
}

/**
 * Creates a collection that contains the given items (and environments), together with an item provider stub for it.
 * The provider type is specific to each package, so it has to be passed as type argument.
 */
export function createCollectionWithItems<TProvider>(
    items: CollectionItem[],
    format: CollectionFormat,
    environmentNames: string[] = [],
    rootDirectory?: string,
    options?: CollectionOptions,
) {
    const collection = createCollectionWithEnvironments(
        environmentNames.map((name) => ({ name })),
        format,
        rootDirectory,
        options,
    );
    items.forEach((item) =>
        collection.addItem({ item, additionalData: undefined }),
    );

    return {
        collection,
        itemProvider: createItemProviderStub<TProvider>(
            collection.getRootDirectory(),
            format,
            collection,
        ),
    };
}

export interface ParsedCollectionFile {
    item: CollectionItem;
    /**
     * If defined, the variable references, OAuth2 token configs and auth of the content are stored as additional data of the item (like it is done for collections that are loaded from disk).
     * For directories, it is the content of their settings file.
     */
    content?: string;
}

/**
 * Like `createCollectionWithItems`, but stores the variable references, OAuth2 token configs and auth of the file contents as additional data of the items.
 *  * The root directory is always registered by the collection itself, so an entry for it only sets its additional data.
 */
export function createCollectionWithParsedFiles<TProvider>(
    files: ParsedCollectionFile[],
    format: CollectionFormat,
    rootDirectory = absolutePath("collection"),
    options?: CollectionOptions,
) {
    const { collection, itemProvider } = createCollectionWithItems<TProvider>(
        [],
        format,
        [],
        rootDirectory,
        options,
    );

    for (const { item, content } of files) {
        const parsedFile =
            content == undefined
                ? undefined
                : getParsedFileData(
                      content,
                      // Use the same item type as when loading a collection from disk.
                      getItemTypeForParsing(
                          item.getItemType(),
                          normalizePath(item.getPath()) ==
                              normalizePath(rootDirectory),
                      ),
                      format,
                  );
        const additionalData = parsedFile && {
            variableReferences: parsedFile.sections.flatMap(
                ({ kind, name, variableReferences }) =>
                    variableReferences.map((reference) => ({
                        reference,
                        sectionKind: kind,
                        sectionName: name,
                    })),
            ),
            oAuth2TokenConfigs: parsedFile.oAuth2TokenConfigs,
            auth: parsedFile.auth,
        };
        const existingData = collection.getStoredDataForPath(item.getPath());

        if (existingData) {
            // Use the given item, so that e.g. the settings file path of the root directory is set.
            existingData.item = item;
            existingData.additionalData = additionalData;
        } else {
            collection.addItem({ item, additionalData });
        }
    }

    return { collection, itemProvider };
}

/**
 * Creates a Bru collection whose settings define the variable `tenant` and whose folder `lib` defines the variable `folderVar`.
 */
export function createCollectionWithTenantAndFolderVariables() {
    const root = absolutePath("collection");

    return createCollectionWithParsedFiles(
        [
            {
                item: new CollectionDirectory(
                    root,
                    join(root, "collection.bru"),
                ),
                content: "vars:pre-request {\n  tenant: acme\n}\n",
            },
            {
                item: new CollectionDirectory(
                    join(root, "lib"),
                    join(root, "lib", "folder.bru"),
                    1,
                ),
                content: "vars:pre-request {\n  folderVar: x\n}\n",
            },
        ],
        CollectionFormat.Bru,
        root,
    ).collection;
}

/**
 * The shortest content of a `bruno.json` that is accepted as the root file of a Bru collection (see `isCollectionRootFileContent`).
 */
export const minimalBrunoJson = JSON.stringify({ type: "collection" });

/**
 * The shortest content of an `opencollection.yml` that is accepted as the root file of a Yaml collection (see `isCollectionRootFileContent`).
 */
export const minimalOpenCollectionYml = "opencollection: 1.0.0\n";
