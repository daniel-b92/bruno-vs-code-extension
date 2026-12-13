import { ParsedAuthWithType } from "../../internal/yamlFormat/interfaces";
import { ParsedAuth, WithKeyAndValueRange } from "./interfaces";

/** An auth map with a type has properties, unlike the scalar `inherit`. */
export function isAuthWithType(
    auth: ParsedAuth,
): auth is WithKeyAndValueRange<ParsedAuthWithType> {
    return "properties" in auth.value;
}

/** An inherited auth is the scalar `inherit`, which is parsed without properties (unlike an auth map with a type). */
export function isInheritedAuth(auth: ParsedAuth) {
    return !isAuthWithType(auth);
}
