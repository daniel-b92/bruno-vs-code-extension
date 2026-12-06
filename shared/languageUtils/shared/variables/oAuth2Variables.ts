import { Range } from "../../..";

export const OAUTH2_VARIABLE_PREFIX = "$oauth2.";

/** The token ID of OAuth2 configs in `.bru` files that don't define a `credentials_id`. */
export const DEFAULT_OAUTH2_TOKEN_ID = "credentials";

/** The fields of a stored OAuth2 token that are offered for the variables `$oauth2.<id>.<field>`. */
export const OAUTH2_TOKEN_FIELDS = [
    { name: "access_token", description: "The access token" },
    { name: "refresh_token", description: "The refresh token" },
    { name: "id_token", description: "The ID token (OpenID Connect)" },
    { name: "token_type", description: "The type of the token, e.g. `Bearer`" },
    { name: "expires_in", description: "The lifetime of the token in seconds" },
    { name: "scope", description: "The scope that was granted for the token" },
    {
        name: "created_at",
        description:
            "The time the token was stored (ms since epoch), added by Bruno",
    },
] as const;

/** An OAuth2 config in a file, that defines the ID of a token (`credentials_id` in `.bru` files, `tokenConfig.id` in `yaml` files). */
export interface OAuth2TokenConfig {
    tokenId: string;
    /** The range of the value of `credentials_id` / `tokenConfig.id`, or the range of the auth block / map if the default ID is used. */
    range: Range;
    /** E.g. `auth:oauth2` (Bru), `http.auth` or `request.auth` (Yaml). */
    sectionName: string;
}

/** @returns the name of the variable (without `{{` and `}}`) that Bruno provides for the given field of the token. */
export function getOAuth2VariableName(tokenId: string, field: string) {
    return `${OAUTH2_VARIABLE_PREFIX}${tokenId}.${field}`;
}

/**
 * Bruno resolves the variables via a path lookup that checks the flat key first, so token IDs can contain dots.
 * Because of that, the ID is determined by matching against the known IDs.
 *
 * @returns the longest known token ID for which the name starts with `$oauth2.<id>.`, or `undefined` if there is none.
 */
export function getOAuth2TokenIdFromVariableName(
    name: string,
    knownTokenIds: string[],
) {
    return knownTokenIds
        .filter(
            (id) =>
                id.length > 0 &&
                name.startsWith(getOAuth2VariableName(id, "")) &&
                name.length > getOAuth2VariableName(id, "").length,
        )
        .reduce<string | undefined>(
            (longest, id) =>
                longest == undefined || id.length > longest.length
                    ? id
                    : longest,
            undefined,
        );
}

export function isOAuth2VariableName(name: string) {
    return name.startsWith(OAUTH2_VARIABLE_PREFIX);
}

export function areOAuth2TokenConfigsEquivalent(
    configs1: OAuth2TokenConfig[],
    configs2: OAuth2TokenConfig[],
) {
    return (
        configs1.length == configs2.length &&
        configs1.every(
            (config1, i) =>
                config1.tokenId == configs2[i].tokenId &&
                config1.sectionName == configs2[i].sectionName &&
                config1.range.equals(configs2[i].range),
        )
    );
}
