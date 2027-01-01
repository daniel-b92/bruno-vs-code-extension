/**
 * Returns the key as Bruno writes it in a dictionary block of a `.bru` file:
 * in double quotes (with double quotes in the key escaped as `\"`) if the key contains
 * a colon, a space, a double quote or a brace, and as it is otherwise.
 * This is the same rule as `getKeyString` in Bruno's `bruno-lang` package.
 */
export function getKeyStringForDictionaryBlock(key: string) {
    const quotableChars = [":", '"', "{", "}", " "];

    return quotableChars.some((char) => key.includes(char))
        ? `"${key.replaceAll('"', '\\"')}"`
        : key;
}
