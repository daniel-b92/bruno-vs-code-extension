import { Range } from "..";

/** The auth that is defined in a folder or collection settings file. */
export interface AuthDefinition {
    /** As written in the file, e.g. `bearer`, `none` or `inherit`. */
    mode: string;
    /** Range of the mode value (Bru: `mode` field, Yaml: `type` value or `auth` value), if there is one. */
    range?: Range;
    /** The active, non-empty fields of the auth, as written in the file. */
    fields: { key: string; value: string }[];
}

export function areAuthDefinitionsEquivalent(
    auth1: AuthDefinition | undefined,
    auth2: AuthDefinition | undefined,
) {
    if (!auth1 || !auth2) {
        return auth1 == auth2;
    }

    const areRangesEqual =
        auth1.range && auth2.range
            ? auth1.range.equals(auth2.range)
            : auth1.range == auth2.range;

    return (
        auth1.mode == auth2.mode &&
        areRangesEqual &&
        auth1.fields.length == auth2.fields.length &&
        auth1.fields.every(
            ({ key, value }, i) =>
                key == auth2.fields[i].key && value == auth2.fields[i].value,
        )
    );
}
