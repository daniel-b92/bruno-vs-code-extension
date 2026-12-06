export const PROCESS_ENV_PREFIX = "process.env.";

const BRACKET_NOTATION_PATTERN = /^process\.env\[(['"])([^'"\\]+)\1\]$/;

/**
 * Bruno resolves `{{process.env.KEY}}` by a path lookup in the process env object. So a key that contains a dot can only be referenced
 * with the bracket notation (e.g. `process.env['a.b']`).
 *
 * @returns the key of the `.env` file that is referenced by the given variable name or `undefined`, if the name does not reference a key.
 */
export function getProcessEnvKeyFromVariableName(name: string) {
    if (name.startsWith(PROCESS_ENV_PREFIX)) {
        const key = name.substring(PROCESS_ENV_PREFIX.length);

        return key.length > 0 && !key.includes(".") ? key : undefined;
    }

    return BRACKET_NOTATION_PATTERN.exec(name)?.[2];
}

/**
 * Returns the text that references the given key of the `.env` file in a variable reference (without the surrounding `{{` and `}}`).
 *
 * @param quote the quote character for the bracket notation (used for keys with a dot). It must not end the string that surrounds the reference,
 * e.g. a double quote within a single-quoted Yaml string.
 */
export function getProcessEnvVariableReferenceText(
    key: string,
    quote: "'" | '"' = "'",
) {
    return key.includes(".")
        ? `process.env[${quote}${key}${quote}]`
        : `${PROCESS_ENV_PREFIX}${key}`;
}
