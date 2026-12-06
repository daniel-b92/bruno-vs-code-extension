import {
    AuthBlockName,
    Block,
    DEFAULT_OAUTH2_TOKEN_ID,
    DictionaryBlockSimpleField,
    OAuth2AuthBlocksCommonKeys,
    OAuth2GrantType,
    OAuth2TokenConfig,
} from "../../..";

/**
 * Determines the token IDs like Bruno does:
 * - Only the first enabled `credentials_id` is used. A missing or empty one results in the default ID `credentials`.
 * - Blocks without a known `grant_type` are ignored, because Bruno doesn't build a config for them.
 * - The auth mode is not considered.
 */
export function getOAuth2TokenConfigsFromBruBlocks(
    blocks: Block[],
): OAuth2TokenConfig[] {
    return blocks
        .filter(
            ({ name, content }) =>
                name == AuthBlockName.OAuth2Auth && Array.isArray(content),
        )
        .flatMap((block): OAuth2TokenConfig[] => {
            const fields = (block.content as object[])
                .filter(isSimpleField)
                .filter(({ disabled }) => !disabled);
            const grantType = getFirstField(
                fields,
                OAuth2AuthBlocksCommonKeys.GrantType,
            )?.value.trim();

            if (
                !(Object.values(OAuth2GrantType) as string[]).includes(
                    grantType ?? "",
                )
            ) {
                return [];
            }

            const idField = getFirstField(
                fields,
                OAuth2AuthBlocksCommonKeys.CredentialsId,
            );
            const id = idField?.value.trim();

            return [
                {
                    tokenId: id ? id : DEFAULT_OAUTH2_TOKEN_ID,
                    range: id && idField ? idField.valueRange : block.nameRange,
                    sectionName: block.name,
                },
            ];
        });
}

function getFirstField(fields: DictionaryBlockSimpleField[], key: string) {
    return fields.find((field) => field.key == key);
}

function isSimpleField(field: object): field is DictionaryBlockSimpleField {
    return "key" in field && "value" in field;
}
