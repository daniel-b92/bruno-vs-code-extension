import { afterEach } from "@jest/globals";
import { join } from "path";
import {
    BrunoAppFile,
    BrunoRequestFile,
    CollectionFormat,
    getFileExtensionForFormat,
} from "@global_shared";
import {
    createCollectionWithItems,
    useTemporaryDirectories,
} from "@global_shared/_testingUtils";
import { Diagnostic } from "vscode-languageserver";
import { TypedCollection, TypedCollectionItemProvider } from "..";
import {
    FileTypeLanguageFeatures,
    LanguageFeatureSettings,
} from "../languageFeatures/fileTypeLanguageFeatures";
import { isSequencePrefixDiagnosticData } from "../diagnostics/sequencePrefix/getSequencePrefixDiagnostic";

export type LanguageFeatureSettingsOptions = {
    sequencePrefixEnabled?: boolean;
    configuredEnvironmentName?: string;
};

/** Creates the settings of the language features, as they are provided by the server. */
export function createLanguageFeatureSettings({
    sequencePrefixEnabled = false,
    configuredEnvironmentName,
}: LanguageFeatureSettingsOptions = {}): LanguageFeatureSettings {
    return {
        getConfiguredTestEnvironment: async () => configuredEnvironmentName,
        isPrefixingNamesWithSequenceEnabled: async () => sequencePrefixEnabled,
    };
}

/**
 * Must be called within a `describe` block, since it registers the cleanup after each test.
 *
 * Returns a function that creates the language features of a file type for a new collection in a temporary directory.
 * The collection contains the given files, both on disk and as items. Files whose name starts with `app` are added as
 * app files, all others as request files.
 */
export function useLanguageFeaturesForTemporaryCollections<
    T extends FileTypeLanguageFeatures,
>(
    createFeatures: (
        itemProvider: TypedCollectionItemProvider,
        settings: LanguageFeatureSettings,
    ) => T,
) {
    const createTemporaryDirectory = useTemporaryDirectories();
    const createdFeatures: T[] = [];

    afterEach(() => createdFeatures.splice(0).forEach((f) => f.dispose()));

    return async ({
        format,
        files = {},
        settings,
    }: {
        format: CollectionFormat;
        /** The content of the files by their path relative to the collection root. */
        files?: Record<string, string>;
        settings?: LanguageFeatureSettingsOptions;
    }) => {
        const rootDirectory = await createTemporaryDirectory(files);
        const path = (name: string) => join(rootDirectory, name);
        const { collection, itemProvider } =
            createCollectionWithItems<TypedCollectionItemProvider>(
                Object.keys(files).map((name) =>
                    name.startsWith("app")
                        ? new BrunoAppFile(path(name))
                        : new BrunoRequestFile(path(name)),
                ),
                format,
                [],
                rootDirectory,
            );
        const features = createFeatures(
            itemProvider,
            createLanguageFeatureSettings(settings),
        );
        createdFeatures.push(features);

        return { features, collection, path };
    };
}

/** Creates an item provider stub, for which the given collections have an additional context root that contains every file. */
export function createItemProviderStubForContextRoots(
    collections: TypedCollection[],
) {
    return {
        getCollectionsWithAdditionalContextRootContainingItem: () =>
            collections,
    } as unknown as TypedCollectionItemProvider;
}

/** Creates a diagnostic for a file name that does not match the sequence, as it is passed to the quick fixes. */
export function createSequencePrefixDiagnostic(
    format: CollectionFormat,
): Diagnostic {
    const extension = getFileExtensionForFormat(format);

    return {
        message: "The name does not match the sequence",
        range: {
            start: { line: 1, character: 0 },
            end: { line: 1, character: 1 },
        },
        data: {
            kind: "renameToMatchSequence",
            sourcePath: `/collection/old-name${extension}`,
            targetPath: `/collection/new-name${extension}`,
            isFile: true,
        },
    };
}

export function isSequencePrefixDiagnostic({ data }: Diagnostic) {
    return isSequencePrefixDiagnosticData(data);
}
