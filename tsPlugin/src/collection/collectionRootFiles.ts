import { basename } from "path";
import type * as ts from "typescript/lib/tsserverlibrary";
import {
    CollectionFormat as CollectionFormatInExtension,
    getCollectionRootFileName,
    isCollectionRootFileContent,
} from "@global_shared";
import { CollectionFormat } from "../constants";

const formatsInExtension = {
    [CollectionFormat.Bru]: CollectionFormatInExtension.Bru,
    [CollectionFormat.Yaml]: CollectionFormatInExtension.Yaml,
};

export function isCollectionRootFileName(fileName: string) {
    return getFormatForRootFileName(fileName) != undefined;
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

    const format = getFormatForRootFileName(fileName);

    return format &&
        isCollectionRootFileContent(content, formatsInExtension[format])
        ? format
        : undefined;
}

function getFormatForRootFileName(fileName: string) {
    const name = basename(fileName);

    return Object.values(CollectionFormat).find(
        (format) =>
            getCollectionRootFileName(formatsInExtension[format]) == name,
    );
}
