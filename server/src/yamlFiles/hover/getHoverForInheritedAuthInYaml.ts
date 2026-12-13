import { BrunoFileType, Position, Range } from "@global_shared";
import { dirname } from "path";
import { LanguageRequestWithTestEnvironmentInfo } from "../../shared";
import { getHoverForInheritedAuth } from "../../shared/auth/getHoverForInheritedAuth";

/** The parts of a parsed auth that are needed for the hover. */
type ParsedAuth = { value: object; valueRange: Range };

/** Returns `undefined`, if the position is not on an inherited auth. */
export function getHoverForInheritedAuthInYaml(
    {
        baseRequest: { filePath, position },
        collection,
    }: Pick<
        LanguageRequestWithTestEnvironmentInfo,
        "baseRequest" | "collection"
    >,
    itemType: BrunoFileType.RequestFile | BrunoFileType.FolderSettingsFile,
    /** The auth of each section of the file that can define one. */
    auths: (ParsedAuth | undefined)[],
) {
    const inherited = auths.find((auth) => isInheritedAt(auth, position));

    if (!inherited) {
        return undefined;
    }

    return getHoverForInheritedAuth(
        collection,
        itemType == BrunoFileType.FolderSettingsFile
            ? dirname(dirname(filePath))
            : dirname(filePath),
        inherited.valueRange,
    );
}

function isInheritedAt(auth: ParsedAuth | undefined, position: Position) {
    // Auth that is inherited has no properties.
    return (
        auth !== undefined &&
        !("properties" in auth.value) &&
        auth.valueRange.contains(position)
    );
}
