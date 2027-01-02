import {
    LineBreakType,
    ParsedHttpParam,
    Position,
    Range,
    TextDocumentHelper,
    getYamlIndentationStep,
    HttpParamType,
} from "@global_shared";
import { isDeepStrictEqual } from "node:util";
import { isAlias, isNode, parseDocument, stringify, visit } from "yaml";
import { TextEdit } from "vscode-languageserver";
import { TextDocument } from "vscode-languageserver-textdocument";
import { YamlUrlParamsInfo } from "./getYamlUrlParamsInfo";

export interface NewParam {
    name: string;
    value: string;
    type: HttpParamType;
    existing?: ParsedHttpParam;
}

export interface ParamChanges {
    remove: ParsedHttpParam[];
    add: NewParam[];
    /** If defined and removed, the new entries take its place. Otherwise, they are appended to the existing entries. */
    addInPlaceOf?: ParsedHttpParam;
}

/**
 * Applies the changes to the entries of `params` with targeted edits, so that comments and formatting of the file are kept.
 * Removes the whole `params` key, if no entries would be left.
 *
 * @returns No edits, if the structure of the file is not supported (e.g. `params` written as flow sequence).
 */
export function applyParamChanges(
    docHelper: TextDocumentHelper,
    info: YamlUrlParamsInfo,
    changes: ParamChanges[],
): TextEdit[] {
    const edits = getParamEdits(docHelper, info, changes);
    const queryChanges = changes.some(
        ({ add, remove }) =>
            add.some(({ type }) => type === HttpParamType.Query) ||
            remove.some(
                ({ properties: { type } }) =>
                    type?.value === HttpParamType.Query,
            ),
    );
    return !queryChanges ||
        !edits.length ||
        queryEditsAreSafe(docHelper, info, changes, edits)
        ? edits
        : [];
}

/** Check the edited document against the intended semantic change, not just its syntax. */
function queryEditsAreSafe(
    docHelper: TextDocumentHelper,
    info: YamlUrlParamsInfo,
    changes: ParamChanges[],
    edits: TextEdit[],
) {
    const originalText = docHelper.getText();
    const original = parseDocument(originalText);
    if (original.errors.length) return false;

    // Only references in params or its ancestors could be changed by these edits.
    // Refuse those, but allow anchors/aliases elsewhere in the document.
    const isReference = (node: unknown) =>
        isAlias(node) ||
        (isNode(node) && "anchor" in node && Boolean(node.anchor));
    if (
        isReference(original.contents) ||
        isReference(original.get("http", true))
    ) {
        return false;
    }
    let hasReferences = false;
    const params = original.getIn(["http", "params"], true);
    if (isNode(params)) {
        visit(params, (_, node) => {
            if (isReference(node)) {
                hasReferences = true;
                return visit.BREAK;
            }
        });
    }
    if (hasReferences) return false;

    try {
        const before = original.toJS() as { http?: Record<string, unknown> };
        if (!before.http) return false;
        const old = before.http.params ?? [];
        if (!Array.isArray(old) || old.length !== info.allEntries.length)
            return false;
        const entries = new Map(
            info.allEntries.map((entry, index) => [
                entry,
                old[index] as Record<string, unknown>,
            ]),
        );
        const remove = changes.flatMap(({ remove }) => remove);
        const add = changes.flatMap(({ add }) => add);
        const replacements = add.map(({ name, value, type, existing }) => {
            if (!existing) return { name, value, type };
            const previous = entries.get(existing)!;
            return existing.hasValueKey &&
                existing.properties.value?.value === value
                ? previous
                : { ...previous, value };
        });
        const addInPlaceOf = changes.find(
            ({ addInPlaceOf }) => addInPlaceOf && remove.includes(addInPlaceOf),
        )?.addInPlaceOf;
        const inPlace =
            add.length === remove.length &&
            add.every((param, index) => param.existing === remove[index]);
        const expected = info.allEntries.flatMap((entry) => {
            if (!remove.includes(entry)) return [entries.get(entry)!];
            if (inPlace) return [replacements[remove.indexOf(entry)]];
            return entry === addInPlaceOf ? replacements : [];
        });
        if (!inPlace && !addInPlaceOf) expected.push(...replacements);
        if (expected.length) before.http.params = expected;
        else delete before.http.params;

        const applied = TextDocument.applyEdits(
            TextDocument.create("file:///request.yml", "yaml", 0, originalText),
            edits,
        );
        const after = parseDocument(applied);
        return !after.errors.length && isDeepStrictEqual(after.toJS(), before);
    } catch {
        // Refuse unfamiliar YAML structures rather than risking a lossy save.
        return false;
    }
}

function getParamEdits(
    docHelper: TextDocumentHelper,
    info: YamlUrlParamsInfo,
    changes: ParamChanges[],
): TextEdit[] {
    const remove = changes.flatMap((c) => c.remove);
    const add = changes.flatMap((c) => c.add);
    const addInPlaceOf = changes.find(
        ({ addInPlaceOf }) => addInPlaceOf && remove.includes(addInPlaceOf),
    )?.addInPlaceOf;

    if (remove.length == 0 && add.length == 0) {
        return [];
    }

    // New entries can only be written in block style, so a `http` section in flow style (`{...}`) is not supported.
    if (isFlowMap(docHelper, info.http.valueRange)) {
        return [];
    }

    const context = {
        docHelper,
        info,
        lineBreak: docHelper.getMostUsedLineBreak() ?? LineBreakType.Lf,
    };

    if (!info.params) {
        return add.length > 0 && !hasParamsKey(docHelper, info)
            ? [insertNewParamsKey(context, add)]
            : [];
    }

    if (info.params.isFlowSequence) {
        return [];
    }

    if (info.allEntries.length > 0 && !hasDashBeforeEveryEntry(context)) {
        return [];
    }

    if (add.length == 0 && info.allEntries.every((e) => remove.includes(e))) {
        return [removeParamsKey(context)];
    }

    const { propertyColumn, dashColumn } = getEntryColumns(context);
    // Standalone comments immediately preceding a query entry belong to that entry.
    // Comments before the first item in the sequence are comments on params itself.
    const queryEntries = new Set(
        info.enabledQueryParams.map(({ entry }) => entry),
    );
    const ranges = new Map(
        remove.map((entry) => [
            entry,
            getLinesRange(context, entry, queryEntries.has(entry), dashColumn),
        ]),
    );
    const newEntries = add.map((param) =>
        param.existing
            ? getTextForExistingEntry(
                  context,
                  param,
                  ranges.get(param.existing)!,
              )
            : getTextForEntry(param, dashColumn, propertyColumn).join(
                  context.lineBreak,
              ) + context.lineBreak,
    );
    if (newEntries.some((entry) => entry === undefined)) {
        return [];
    }
    // If only values changed, leave every entry in its original position.
    if (
        add.length === remove.length &&
        add.every((param, index) => param.existing === remove[index])
    ) {
        return remove.flatMap((entry, index) => {
            const range = ranges.get(entry)!;
            const previous = docHelper.getText(range);
            const replacement = keepLineEnding(previous, newEntries[index]!);
            return previous === replacement
                ? []
                : [TextEdit.replace(range, replacement)];
        });
    }
    const newEntriesText = newEntries.join("");

    const edits = remove.map((entry) => {
        const range = ranges.get(entry)!;
        return entry == addInPlaceOf && newEntriesText
            ? TextEdit.replace(
                  range,
                  keepLineEnding(docHelper.getText(range), newEntriesText),
              )
            : TextEdit.del(range);
    });

    if (newEntriesText && !addInPlaceOf) {
        edits.push(
            insertLinesAfter(
                context,
                getLastLineOfRange(info.params.valueRange),
                newEntriesText,
            ),
        );
    }

    return edits;
}

interface EditContext {
    docHelper: TextDocumentHelper;
    info: YamlUrlParamsInfo;
    lineBreak: LineBreakType;
}

function isFlowMap(docHelper: TextDocumentHelper, { start }: Range) {
    return docHelper.getLineByIndex(start.line)[start.character] == "{";
}

function insertNewParamsKey(context: EditContext, add: NewParam[]): TextEdit {
    const { info, lineBreak, docHelper } = context;
    const keyColumn = info.url.keyRange.start.character;
    const dashColumn = keyColumn + getYamlIndentationStep(docHelper);
    const lines = [
        `${" ".repeat(keyColumn)}params:`,
        ...add.flatMap((param) =>
            getTextForEntry(param, dashColumn, dashColumn + DASH_WIDTH),
        ),
    ];

    return insertLinesAfter(
        context,
        getLastLineOfRange(info.http.valueRange),
        lines.join(lineBreak) + lineBreak,
    );
}

function removeParamsKey({ info, docHelper }: EditContext) {
    const keyLine = info.params!.keyRange.start.line;
    const lastLine = getLastLineOfRange(info.params!.valueRange);

    return TextEdit.del(
        new Range(
            new Position(keyLine, 0),
            lastLine + 1 < docHelper.getLineCount()
                ? new Position(lastLine + 1, 0)
                : new Position(
                      lastLine,
                      docHelper.getLineByIndex(lastLine).length,
                  ),
        ),
    );
}

/** The key could also exist with a value that is not a valid sequence. In that case, the file must not be touched. */
function hasParamsKey(
    docHelper: TextDocumentHelper,
    { http, url }: YamlUrlParamsInfo,
) {
    const keyColumn = url.keyRange.start.character;

    return docHelper
        .getAllLines(http.valueRange.start.line)
        .filter(({ index }) => index <= http.valueRange.end.line)
        .some(({ content }) =>
            new RegExp(`^ {${keyColumn}}params\\s*:`).test(content),
        );
}

function hasDashBeforeEveryEntry({ docHelper, info }: EditContext) {
    return info.allEntries.every(({ valueRange: { start } }) =>
        /^\s*-\s+$/.test(
            docHelper.getLineByIndex(start.line).slice(0, start.character),
        ),
    );
}

function getEntryColumns({ docHelper, info }: EditContext) {
    const firstEntryStart = info.allEntries[0]?.valueRange.start;

    if (!firstEntryStart) {
        const dashColumn =
            info.params!.keyRange.start.character +
            getYamlIndentationStep(docHelper);

        return { dashColumn, propertyColumn: dashColumn + DASH_WIDTH };
    }

    return {
        propertyColumn: firstEntryStart.character,
        dashColumn: docHelper.getLineByIndex(firstEntryStart.line).indexOf("-"),
    };
}

function getTextForEntry(
    { name, value, type }: NewParam,
    dashColumn: number,
    propertyColumn: number,
) {
    const propertyIndent = " ".repeat(propertyColumn);

    return [
        `${" ".repeat(dashColumn)}- name: ${toYamlScalar(name)}`,
        `${propertyIndent}value: ${toYamlScalar(value)}`,
        `${propertyIndent}type: ${type}`,
    ];
}

/** Copies the retained entry verbatim, except for its value if it changed. */
function getTextForExistingEntry(
    { docHelper, lineBreak }: EditContext,
    { existing, value }: NewParam,
    range: Range,
): string | undefined {
    const entry = existing!;
    let text = docHelper.getText(range);
    const previous = entry.properties.value;
    const rawEntry = docHelper.getText(entry.valueRange);
    const isFlow = rawEntry.startsWith("{");
    if (!previous || previous.value !== value) {
        if (previous) {
            const { valueRange } = previous;
            const rawValue = docHelper.getText(valueRange);
            const offset = docHelper.getOffsetForPosition(range.start);
            const start =
                docHelper.getOffsetForPosition(valueRange.start) - offset;
            const end = docHelper.getOffsetForPosition(valueRange.end) - offset;

            // Keep simple existing quoting styles. A JSON string is also a YAML scalar.
            let replacement =
                isFlow || rawValue.startsWith('"')
                    ? JSON.stringify(value)
                    : rawValue.startsWith("'") && !/[\r\n]/.test(value)
                      ? "'" + value.replaceAll("'", "''") + "'"
                      : /[\r\n]/.test(value)
                        ? JSON.stringify(value)
                        : toYamlScalar(value);
            if (/^[|>]/.test(rawValue)) {
                // A block scalar's header comment falls inside the value range.
                const comment = rawValue
                    .split(/\r?\n/, 1)[0]
                    .match(/#[^\r\n]*/)?.[0];
                if (comment) replacement += " " + comment;
            }
            if (rawValue.endsWith("\n")) {
                replacement += rawValue.endsWith("\r\n") ? "\r\n" : "\n";
            }
            // An empty scalar can be directly after the colon or directly before a comment.
            if (rawValue === "") {
                if (text[start - 1] === ":") replacement = " " + replacement;
                if (text[end] === "#") replacement += " ";
            }
            text = text.slice(0, start) + replacement + text.slice(end);
        } else {
            // An invalid value and an absent key both have no parsed string value.
            // Do not create a duplicate key or destroy unsupported user data.
            const parsed = parseDocument(text);
            if (parsed.errors.length || parsed.hasIn([0, "value"])) {
                return undefined;
            }
            if (isFlow) {
                // Insert into a single-line flow mapping instead of adding a block key.
                // Multiline flow maps without a value can have ambiguous comma/comment placement.
                const map = rawEntry.trimEnd();
                if (/[\r\n]/.test(map) || !map.endsWith("}")) return undefined;
                const beforeBrace = map.slice(0, -1);
                const fields = beforeBrace.trimEnd();
                const separator = fields.endsWith(",") ? " " : ", ";
                const insert =
                    fields +
                    separator +
                    "value: " +
                    JSON.stringify(value) +
                    beforeBrace.slice(fields.length) +
                    "}";
                const offset =
                    docHelper.getOffsetForPosition(entry.valueRange.start) -
                    docHelper.getOffsetForPosition(range.start);
                text =
                    text.slice(0, offset) +
                    insert +
                    text.slice(offset + map.length);
            } else {
                text +=
                    (text.endsWith("\n") ? "" : lineBreak) +
                    " ".repeat(entry.valueRange.start.character) +
                    "value: " +
                    (/[\r\n]/.test(value)
                        ? JSON.stringify(value)
                        : toYamlScalar(value));
            }
        }
    }
    return text.endsWith("\n") ? text : text + lineBreak;
}

/** Quotes the scalar if necessary, so that e.g. the value `1` stays a string. */
export function toYamlScalar(value: string) {
    return stringify(value, { lineWidth: 0 }).trimEnd();
}

/** Whole lines of an entry, including attached standalone comments and the final line break. */
function getLinesRange(
    { docHelper, info }: EditContext,
    entry: ParsedHttpParam,
    includeLeadingComments: boolean,
    dashColumn: number,
) {
    let startLine = entry.valueRange.start.line;
    const index = info.allEntries.indexOf(entry);
    const previous = info.allEntries[index - 1];
    if (includeLeadingComments && previous) {
        const minimum = getLastLineOfRange(previous.valueRange) + 1;
        let scan = startLine - 1;
        let foundComment = false;
        for (; scan >= minimum; scan--) {
            const line = docHelper.getLineByIndex(scan);
            if (line.trim() === "") break;
            if (
                line.slice(0, dashColumn) !== " ".repeat(dashColumn) ||
                !line.slice(dashColumn).startsWith("#")
            )
                break;
            foundComment = true;
        }
        if (foundComment) startLine = scan + 1;
    }
    let lastLine = getLastLineOfRange(entry.valueRange);
    if (includeLeadingComments) {
        const next = info.allEntries[index + 1];
        const maximum = next
            ? next.valueRange.start.line - 1
            : docHelper.getLineCount() - 1;
        // More deeply indented comments after an entry belong to that entry, not the next dash.
        for (let scan = lastLine + 1; scan <= maximum; scan++) {
            const line = docHelper.getLineByIndex(scan);
            if (line.trim() === "") break;
            if (
                line.length - line.trimStart().length <= dashColumn ||
                !line.trimStart().startsWith("#")
            )
                break;
            lastLine = scan;
        }
    }
    return new Range(
        new Position(startLine, 0),
        lastLine + 1 < docHelper.getLineCount()
            ? new Position(lastLine + 1, 0)
            : new Position(lastLine, docHelper.getLineByIndex(lastLine).length),
    );
}

/** Preserve whether the replaced last line had a line break. */
function keepLineEnding(previous: string, replacement: string) {
    return previous.endsWith("\n")
        ? replacement
        : replacement.replace(/\r?\n$/, "");
}

/** A range that ends at the start of a line does not include that line. */
function getLastLineOfRange({ start, end }: Range) {
    return end.character == 0 && end.line > start.line
        ? end.line - 1
        : end.line;
}

function insertLinesAfter(
    { docHelper, lineBreak }: EditContext,
    line: number,
    textWithTrailingLineBreak: string,
) {
    // The last line of the document might not end with a line break.
    return line + 1 < docHelper.getLineCount()
        ? TextEdit.insert(new Position(line + 1, 0), textWithTrailingLineBreak)
        : TextEdit.insert(
              new Position(line, docHelper.getLineByIndex(line).length),
              lineBreak + textWithTrailingLineBreak.slice(0, -lineBreak.length),
          );
}

const DASH_WIDTH = 2;
