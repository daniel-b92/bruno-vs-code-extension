import {
    AuthModeBlockKey,
    Block,
    BrunoFileType,
    getAllMethodBlocks,
    inheritAuthValue,
    isDictionaryBlockSimpleField,
    ItemType,
    MethodBlockKey,
    Position,
    SettingsFileSpecificBlock,
} from "@global_shared";
import { dirname } from "path";
import { getHoverForInheritedAuth } from "../../shared/auth/getHoverForInheritedAuth";
import { BlockRequestWithAdditionalData } from "../shared/interfaces";

/** Returns `undefined`, if the position is not on an inherited auth. */
export function getHoverForInheritedAuthInBlock({
    file: { collection, blockContainingPosition },
    request: { filePath, position },
}: BlockRequestWithAdditionalData<Block>) {
    const itemType = collection
        .getStoredDataForPath(filePath)
        ?.item.getItemType();
    const authKey = getKeyForInheritableAuth(blockContainingPosition, itemType);

    if (!authKey) {
        return undefined;
    }

    const range = getRangeOfInheritValue(
        blockContainingPosition,
        authKey,
        position,
    );

    if (!range) {
        return undefined;
    }

    return getHoverForInheritedAuth(
        collection,
        itemType == BrunoFileType.FolderSettingsFile
            ? dirname(dirname(filePath))
            : dirname(filePath),
        range,
    );
}

/** The key of the field in the block that defines an auth that can be inherited (if there is such a field). */
function getKeyForInheritableAuth(block: Block, itemType?: ItemType) {
    switch (itemType) {
        case BrunoFileType.RequestFile:
            return getAllMethodBlocks([block]).length > 0
                ? MethodBlockKey.Auth
                : undefined;
        case BrunoFileType.FolderSettingsFile:
            return block.name == SettingsFileSpecificBlock.AuthMode
                ? AuthModeBlockKey.Mode
                : undefined;
        default:
            return undefined;
    }
}

function getRangeOfInheritValue(
    { content }: Block,
    authKey: string,
    position: Position,
) {
    return Array.isArray(content)
        ? content
              .filter(isDictionaryBlockSimpleField)
              .find(
                  ({ key, value, disabled, valueRange }) =>
                      key == authKey &&
                      !disabled &&
                      value.trim() == inheritAuthValue &&
                      valueRange.contains(position),
              )?.valueRange
        : undefined;
}
