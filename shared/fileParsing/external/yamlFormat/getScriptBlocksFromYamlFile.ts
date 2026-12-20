import { YAMLMap, isMap, isScalar, isSeq } from "yaml";
import { BrunoFileType, ItemType, Range, TextDocumentHelper } from "../../..";
import { YamlParsingOptions } from "./interfaces";
import {
    CommonParsingArgs,
    ParsedScript,
} from "../../internal/yamlFormat/interfaces";
import { parseDocumentIntoYamlMap } from "../../internal/yamlFormat/util/parseDocumentIntoYamlMap";
import { parseScriptsFromYamlSequence } from "../../internal/yamlFormat/brunoSpecific/parseScriptsFromYamlSequence";
import {
    RequestFileRuntimeProperty,
    TopLevelRequestFileProperty,
} from "./constants/requestFileConstants";
import { TopLevelFolderSettingsProperty } from "./constants/folderSettingsFileConstants";
import { TopLevelCollectionSettingsProperty } from "./constants/collectionSettingsFileConstants";
import { getBlockScalarContentRange } from "./getBlockScalarContentRange";
import {
    FileInfoProperty,
    FileInfoType,
    ScriptType,
    SettingsFileRequestSectionProperty,
} from "./constants/sharedConstants";
import { parseCollectionSettingsFile } from "./parseCollectionSettingsFile";
import { parseFolderSettingsFile } from "./parseFolderSettingsFile";
import { parseRequestFile } from "./parseRequestFile";

export interface YamlScriptBlock {
    /** Unique within the file, e.g. `scripts[1]:after-response`. */
    name: string;
    scriptType: ScriptType;
    /** The raw lines of the literal block scalar (including the indentation) or the text of the single-line plain scalar. */
    content: string;
    contentRange: Range;
    /** True if the script is defined as a single-line plain scalar. Only possible if `includeSingleLinePlainScalars` is set. */
    isSingleLinePlainScalar: boolean;
}

export interface YamlScriptBlockOptions extends YamlParsingOptions {
    /**
     * If true, scripts defined as single-line plain scalars (`code: bru.getVar("a");`) are returned as well.
     * Their content range starts within the line of the `code` key, so it does not consist of whole lines.
     */
    includeSingleLinePlainScalars?: boolean;
    /**
     * If true, only the sections with the scripts and the request type are read. All other sections are neither parsed nor validated.
     * This is considerably faster for large files (e.g. with many headers), since the whole file does not need to be parsed for every change.
     * The returned scripts are the same. Only the descriptors of the maps (see `mapDescriptors`) are limited to the ones of the scripts.
     */
    skipOtherSections?: boolean;
}

/**
 * Only scripts defined as literal block scalars (`code: |`) are returned (and optionally single-line plain scalars).
 * For all other scalar styles, the raw text in the document is not equal to the code (e.g. due to quotes or line folding).
 */
export function getScriptBlocksFromYamlFile(
    docHelper: TextDocumentHelper,
    itemType: ItemType,
    options?: YamlScriptBlockOptions,
): { requestType?: FileInfoType; blocks: YamlScriptBlock[] } {
    const { scripts, requestType } = options?.skipOtherSections
        ? parseOnlyScripts(docHelper, itemType, options)
        : parseScripts(docHelper, itemType, options);

    return {
        requestType,
        blocks: scripts.flatMap((script, index) => {
            const block = mapToBlock(
                script,
                index,
                docHelper,
                options?.includeSingleLinePlainScalars ?? false,
            );
            return block ? [block] : [];
        }),
    };
}

function parseScripts(
    docHelper: TextDocumentHelper,
    itemType: ItemType,
    options?: YamlParsingOptions,
) {
    switch (itemType) {
        case BrunoFileType.RequestFile: {
            const { properties } =
                parseRequestFile(docHelper, options).result ?? {};
            return {
                scripts: properties?.runtime?.properties.scripts ?? [],
                requestType: properties?.info?.properties.type?.value,
            };
        }
        case BrunoFileType.FolderSettingsFile:
            return {
                scripts:
                    parseFolderSettingsFile(docHelper, options).result
                        ?.properties.request?.properties.scripts ?? [],
            };
        case BrunoFileType.CollectionSettingsFile:
            return {
                scripts:
                    parseCollectionSettingsFile(docHelper, options).result
                        ?.properties.request?.properties.scripts ?? [],
            };
        default:
            return { scripts: [] };
    }
}

function parseOnlyScripts(
    docHelper: TextDocumentHelper,
    itemType: ItemType,
    options?: YamlParsingOptions,
): { scripts: ParsedScript[]; requestType?: FileInfoType } {
    const commonArgs: CommonParsingArgs = {
        docHelper,
        fullDocumentRange: docHelper.getTextRange(),
        mapDescriptors: options?.mapDescriptors,
        continueOnSyntaxErrors: options?.continueOnSyntaxErrors,
        parsedDocument: options?.parsedDocument,
    };
    const maybeTopLevelMap = parseDocumentIntoYamlMap(commonArgs);

    if ("errors" in maybeTopLevelMap) {
        return { scripts: [] };
    }

    const { map } = maybeTopLevelMap;
    const scriptsSequence = getScriptsSequence(map, itemType);

    return {
        scripts: scriptsSequence
            ? (parseScriptsFromYamlSequence(scriptsSequence, commonArgs)
                  .result ?? [])
            : [],
        requestType:
            itemType == BrunoFileType.RequestFile
                ? getRequestType(map)
                : undefined,
    };
}

function getScriptsSequence(topLevelMap: YAMLMap, itemType: ItemType) {
    const [sectionKey, scriptsKey] =
        itemType == BrunoFileType.RequestFile
            ? [
                  TopLevelRequestFileProperty.Runtime,
                  RequestFileRuntimeProperty.Scripts,
              ]
            : itemType == BrunoFileType.FolderSettingsFile
              ? [
                    TopLevelFolderSettingsProperty.Request,
                    SettingsFileRequestSectionProperty.Scripts,
                ]
              : itemType == BrunoFileType.CollectionSettingsFile
                ? [
                      TopLevelCollectionSettingsProperty.Request,
                      SettingsFileRequestSectionProperty.Scripts,
                  ]
                : [];
    const section = sectionKey ? topLevelMap.get(sectionKey, true) : undefined;
    const scripts = isMap(section) ? section.get(scriptsKey, true) : undefined;

    return isSeq(scripts) ? scripts : undefined;
}

function getRequestType(topLevelMap: YAMLMap) {
    const info = topLevelMap.get(TopLevelRequestFileProperty.Info, true);
    const type = isMap(info)
        ? info.get(FileInfoProperty.Type, true)
        : undefined;

    return isScalar(type) &&
        (Object.values(FileInfoType) as unknown[]).includes(type.value)
        ? (type.value as FileInfoType)
        : undefined;
}

function mapToBlock(
    { properties: { code, type } }: ParsedScript,
    index: number,
    docHelper: TextDocumentHelper,
    includeSingleLinePlainScalars: boolean,
): YamlScriptBlock | undefined {
    if (!code || !type) {
        return undefined;
    }

    const { valueRange } = code;
    const isSingleLinePlainScalar =
        !code.isLiteralBlockScalar &&
        includeSingleLinePlainScalars &&
        code.isPlainScalar &&
        valueRange.start.line == valueRange.end.line;
    const contentRange = code.isLiteralBlockScalar
        ? getBlockScalarContentRange(
              valueRange.start.line,
              valueRange.end,
              docHelper,
          )
        : isSingleLinePlainScalar
          ? valueRange
          : undefined;

    if (!contentRange) {
        return undefined;
    }

    return {
        name: `scripts[${index}]:${type.value}`,
        scriptType: type.value,
        content: docHelper.getText(contentRange),
        contentRange,
        isSingleLinePlainScalar,
    };
}
