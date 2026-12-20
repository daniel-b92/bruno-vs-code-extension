import { basename } from "path";
import type * as ts from "typescript/lib/tsserverlibrary";
import {
    CollectionFormat as CollectionFormatInExtension,
    getCollectionRootFileName,
    isCollectionRootFileContent,
} from "@global_shared";
import { CollectionFormat } from "../constants";

const rootFileNames = {
    [CollectionFormat.Bru]: getCollectionRootFileName(
        CollectionFormatInExtension.Bru,
    ),
    [CollectionFormat.Yaml]: getCollectionRootFileName(
        CollectionFormatInExtension.Yaml,
    ),
};

export function isCollectionRootFileName(fileName: string) {
    const name = basename(fileName);

    return Object.values(rootFileNames).includes(name);
}

/**
 * Returns the files within the given directory, that are named like a root file of a collection.
 * They only define a collection, if their content is valid (see `getFormatOfCollectionRootFile`).
 */
export function getCollectionRootFileCandidates(
    info: ts.server.PluginCreateInfo,
    directoryPath: string,
) {
    return info.serverHost
        .readDirectory(directoryPath, undefined, undefined, undefined, 1)
        .filter(isCollectionRootFileName);
}

export function getFormatOfCollectionRootFile(
    info: ts.server.PluginCreateInfo,
    fileName: string,
) {
    const content = info.languageServiceHost.readFile(fileName);

    if (!content) {
        return undefined;
    }

    const format =
        basename(fileName) == rootFileNames[CollectionFormat.Bru]
            ? CollectionFormat.Bru
            : CollectionFormat.Yaml;

    return isCollectionRootFileContent(content, mapToFormatInExtension(format))
        ? format
        : undefined;
}

function mapToFormatInExtension(format: CollectionFormat) {
    return format == CollectionFormat.Bru
        ? CollectionFormatInExtension.Bru
        : CollectionFormatInExtension.Yaml;
}
