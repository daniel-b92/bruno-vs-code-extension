import {
    DictionaryBlock,
    DictionaryBlockSimpleField,
    isDictionaryBlockDescription,
    isDictionaryBlockSimpleField,
    isDictionaryBlockTypeAnnotation,
} from "@global_shared";

export type ParamField = DictionaryBlockSimpleField & { startLine: number };

/** Include leading annotations in each field's edit range. Skip unsafe blocks. */
export function getParamFields(content: DictionaryBlock["content"]) {
    const fields: ParamField[] = [];
    let startLine: number | undefined;

    for (const item of content) {
        if (isDictionaryBlockSimpleField(item)) {
            fields.push({
                ...item,
                startLine: startLine ?? item.keyRange.start.line,
            });
            startLine = undefined;
        } else if (
            isDictionaryBlockDescription(item) ||
            isDictionaryBlockTypeAnnotation(item)
        ) {
            startLine ??= item.range.start.line;
        } else {
            return undefined;
        }
    }

    return startLine == undefined ? fields : undefined;
}
