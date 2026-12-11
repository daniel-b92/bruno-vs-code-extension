import {
    TextDocumentHelper,
    EnvironmentFileBlockName,
    isBlockDictionaryBlock,
    isArrayBlockField,
    Block,
    Position,
    Range,
    isDictionaryBlockSimpleField,
    parseBlockFromFile,
    parseBruFile,
    RequestFileBlockName,
    isDictionaryBlockField,
    Collection,
    BrunoRequestFile,
    BrunoFileType,
    BrunoEnvironmentFile,
    NonBrunoSpecificItemType,
    NonBrunoFile,
    DictionaryBlockSimpleField,
    PlainTextWithinBlock,
    getFolderSettingsFilePath,
    BrunoFolderSettingsFile,
    getSequenceAndTagsFromMetaBlock,
    ItemType,
    CollectionItem,
    getFileContent,
    getAllExtendsFields,
    BrunoCollectionSettingsFile,
    BrunoAppFile,
    CollectionFormat,
} from "../..";
import {
    createYamlEnvironmentFileInstance,
    createYamlAppFileInstance,
    createYamlRequestFileInstance,
} from "./yamlFormat/createYamlCollectionItems";
import { createCollectionDirectoryInstance } from "./createCollectionDirectoryInstance";

export async function getCollectionItem<T>(
    collection: Collection<T>,
    data: { path: string; itemType: ItemType },
) {
    const { itemType, path } = data;

    switch (itemType) {
        case NonBrunoSpecificItemType.Directory:
            return await createCollectionDirectoryInstance(
                path,
                collection.getFormat(),
                await getFolderSettingsFilePath(
                    collection.isRootDirectory(path),
                    path,
                    collection.getFormat(),
                ),
            );
        default:
            return await getCollectionItemForFile(
                path,
                itemType,
                collection.getFormat(),
            );
    }
}

export async function getCollectionItemForFile(
    path: string,
    itemType: ItemType,
    format: CollectionFormat,
): Promise<CollectionItem | undefined> {
    const isYaml = format == CollectionFormat.Yaml;

    switch (itemType) {
        case BrunoFileType.CollectionSettingsFile:
            return new BrunoCollectionSettingsFile(path);
        case BrunoFileType.FolderSettingsFile:
            return new BrunoFolderSettingsFile(path);
        case BrunoFileType.EnvironmentFile:
            return isYaml
                ? await createYamlEnvironmentFileInstance(path)
                : await createEnvironmentFileInstance(path);
        case BrunoFileType.RequestFile:
            return isYaml
                ? await createYamlRequestFileInstance(path)
                : await createRequestFileInstance(path);
        case BrunoFileType.AppFile:
            return isYaml
                ? await createYamlAppFileInstance(path)
                : await createAppFileInstance(path);
        case NonBrunoSpecificItemType.OtherFileType:
            return new NonBrunoFile(path);
        default:
            return undefined;
    }
}

async function createEnvironmentFileInstance(path: string) {
    const content = await getFileContent(path);

    if (content == undefined) {
        return new BrunoEnvironmentFile(path, []);
    }

    const docHelper = new TextDocumentHelper(content);
    const { blocks, textOutsideOfBlocks } = parseBruFile(
        docHelper,
        BrunoFileType.EnvironmentFile,
    );

    const extendsFields = getAllExtendsFields(docHelper, textOutsideOfBlocks);
    const extendsEnvironmentName =
        extendsFields.length == 1 ? extendsFields[0].value : undefined;

    return new BrunoEnvironmentFile(
        path,
        [...getNonSecretVariables(blocks), ...getSecretVariables(blocks)],
        extendsEnvironmentName,
    );
}

function getNonSecretVariables(blocks: Block[]) {
    const varsBlocks = blocks.filter(
        ({ name }) => name == EnvironmentFileBlockName.Vars,
    );

    if (varsBlocks.length != 1 || !isBlockDictionaryBlock(varsBlocks[0])) {
        return [];
    }

    return varsBlocks[0].content.filter(
        (field) => isDictionaryBlockSimpleField(field) && !field.disabled,
    ) as DictionaryBlockSimpleField[];
}

/** Secret variables are only known by name, their values are never stored in the file. */
function getSecretVariables(blocks: Block[]) {
    const secretVarsBlocks = blocks.filter(
        ({ name }) => name == EnvironmentFileBlockName.SecretVars,
    );

    if (
        secretVarsBlocks.length != 1 ||
        !Array.isArray(secretVarsBlocks[0].content)
    ) {
        return [];
    }

    return secretVarsBlocks[0].content
        .map((field) =>
            isArrayBlockField(field)
                ? !field.disabled && field.entry != ""
                    ? { name: field.entry, range: field.entryRange }
                    : undefined
                : "text" in field
                  ? getSecretVariableFromPlainText(field)
                  : undefined,
        )
        .filter((variable) => variable != undefined)
        .map(({ name, range }) => ({
            key: name,
            keyRange: range,
            value: "",
            valueRange: range,
            secret: true as const,
        }));
}

/**
 * Bruno allows a comma after the last entry and blank lines between the entries and the closing bracket.
 * The affected entries do not have the expected format of an array block, so they are only available as plain text.
 */
function getSecretVariableFromPlainText({ text, range }: PlainTextWithinBlock) {
    const name = /^\s*([\w.-]+)\s*,?\s*$/.exec(text)?.[1];

    if (name == undefined) {
        return undefined;
    }

    const { line } = range.start;
    const startCharacter = text.indexOf(name);

    return {
        name,
        range: new Range(
            new Position(line, startCharacter),
            new Position(line, startCharacter + name.length),
        ),
    };
}

async function createRequestFileInstance(path: string) {
    const fileContent = await getFileContent(path);

    if (fileContent === undefined) {
        return undefined;
    }

    const metaBlockContent = parseBlockFromFile(
        new TextDocumentHelper(fileContent),
        RequestFileBlockName.Meta,
    )?.content;

    const isDictionaryBlock =
        Array.isArray(metaBlockContent) &&
        metaBlockContent.every((field) => isDictionaryBlockField(field));

    if (!isDictionaryBlock) {
        return new BrunoRequestFile(path);
    }

    const { sequence, tags } =
        getSequenceAndTagsFromMetaBlock(metaBlockContent);
    return new BrunoRequestFile(path, sequence, tags);
}

async function createAppFileInstance(path: string) {
    const fileContent = await getFileContent(path);
    const metaBlockContent =
        fileContent === undefined
            ? undefined
            : parseBlockFromFile(
                  new TextDocumentHelper(fileContent),
                  RequestFileBlockName.Meta,
              )?.content;

    return new BrunoAppFile(
        path,
        Array.isArray(metaBlockContent) &&
            metaBlockContent.every((field) => isDictionaryBlockField(field))
            ? getSequenceAndTagsFromMetaBlock(metaBlockContent).sequence
            : undefined,
    );
}
