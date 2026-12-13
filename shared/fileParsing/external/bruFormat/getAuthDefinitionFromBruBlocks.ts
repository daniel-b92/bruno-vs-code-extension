import {
    AuthDefinition,
    AuthModeBlockKey,
    AuthTypes,
    Block,
    BrunoFileType,
    DictionaryBlock,
    getActiveFieldFromDictionaryBlock,
    getExpectedAuthBlockForType,
    isDictionaryBlockSimpleField,
    ItemType,
    SettingsFileSpecificBlock,
} from "../../..";

/**
 * Only folder and collection settings files define an auth that can be inherited.
 *
 * @returns `undefined` for other files and for settings files without an `auth` block, since Bruno skips those when resolving an inherited auth.
 */
export function getAuthDefinitionFromBruBlocks(
    blocks: Block[],
    itemType: ItemType,
): AuthDefinition | undefined {
    if (
        itemType != BrunoFileType.FolderSettingsFile &&
        itemType != BrunoFileType.CollectionSettingsFile
    ) {
        return undefined;
    }

    const authBlock = findDictionaryBlock(
        blocks,
        SettingsFileSpecificBlock.AuthMode,
    );

    if (!authBlock) {
        return undefined;
    }

    const modeField = getActiveFieldFromDictionaryBlock(
        authBlock,
        AuthModeBlockKey.Mode,
    );

    if (
        !modeField ||
        !isDictionaryBlockSimpleField(modeField) ||
        !modeField.value.trim()
    ) {
        return { mode: AuthTypes.None, fields: [] };
    }

    const mode = modeField.value.trim();

    return {
        mode,
        range: modeField.valueRange,
        fields: getFields(
            findDictionaryBlock(blocks, getExpectedAuthBlockForType(mode)),
        ),
    };
}

/**
 * Doesn't require a valid dictionary block (unlike `isBlockDictionaryBlock`), since e.g. an empty line within the block must not hide the auth.
 * The callers need to filter the content for fields.
 */
function findDictionaryBlock(blocks: Block[], name: string) {
    return blocks.find(
        (block) => block.name == name && Array.isArray(block.content),
    ) as DictionaryBlock | undefined;
}

function getFields(block: DictionaryBlock | undefined) {
    return (block?.content ?? [])
        .filter(isDictionaryBlockSimpleField)
        .filter(({ disabled, value }) => !disabled && value.trim() != "")
        .map(({ key, value }) => ({ key, value }));
}
