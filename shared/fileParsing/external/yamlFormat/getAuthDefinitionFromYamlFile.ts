import { isMap, isScalar, LineCounter, YAMLMap } from "yaml";
import {
    AuthDefinition,
    AuthType,
    AuthTypes,
    BrunoFileType,
    CommonAuthMapProperties,
    inheritAuthValue,
    ItemType,
    Position,
    Range,
    TextDocumentHelper,
} from "../../..";
import { ParsedYamlDocument, parseYamlDocument } from "./parseYamlDocument";

/**
 * Only folder and collection settings files define an auth that can be inherited.
 * Like `getOAuth2TokenConfigsFromYamlFile`, it navigates the document without the validating parse, so that syntax errors are tolerated.
 *
 * Unlike in Bru files, Bruno doesn't skip settings files without an auth, but treats them as "no auth". The same applies to invalid auth definitions.
 *
 * @returns `undefined` for other files than settings files.
 */
export function getAuthDefinitionFromYamlFile(
    docHelper: TextDocumentHelper,
    itemType: ItemType,
    /** If defined, it is used instead of parsing the text again. It needs to be the parsed text of the given document helper. */
    alreadyParsed?: ParsedYamlDocument,
): AuthDefinition | undefined {
    if (
        itemType != BrunoFileType.FolderSettingsFile &&
        itemType != BrunoFileType.CollectionSettingsFile
    ) {
        return undefined;
    }

    const { document, lineCounter } =
        alreadyParsed ?? parseYamlDocument(docHelper.getText());
    const { contents } = document;
    const auth = isMap(contents)
        ? contents.getIn(["request", "auth"], true)
        : undefined;

    if (isMap(auth)) {
        return getDefinitionFromMap(auth, lineCounter);
    }

    return {
        mode:
            isScalar(auth) && auth.value === inheritAuthValue
                ? inheritAuthValue
                : AuthTypes.None,
        range: isScalar(auth) ? getRange(auth.range, lineCounter) : undefined,
        fields: [],
    };
}

function getDefinitionFromMap(
    auth: YAMLMap,
    lineCounter: LineCounter,
): AuthDefinition {
    const typeNode = auth.get(CommonAuthMapProperties.type, true);
    const range = getRange(typeNode?.range, lineCounter);
    const type = typeNode?.value;

    if (!(Object.values(AuthType) as unknown[]).includes(type)) {
        return { mode: AuthTypes.None, range, fields: [] };
    }

    return {
        mode: type as AuthType,
        range,
        fields: getFields(auth).filter(
            ({ key }) => key != CommonAuthMapProperties.type,
        ),
    };
}

/** Sequences are left out. The fields of nested maps get a dotted key (e.g. `credentials.clientId`). */
function getFields(map: YAMLMap, keyPrefix = ""): AuthDefinition["fields"] {
    return map.items.flatMap(({ key, value: node }) => {
        const fieldKey = `${keyPrefix}${isScalar(key) ? key.value : key}`;

        if (isMap(node)) {
            return getFields(node, `${fieldKey}.`);
        }

        if (!isScalar(node) || node.value === null) {
            return [];
        }

        // The source is the value as written, e.g. for numbers like `007`.
        const value = node.source ?? String(node.value);

        return value != "" ? [{ key: fieldKey, value }] : [];
    });
}

function getRange(
    range: [number, number, number] | null | undefined,
    lineCounter: LineCounter,
) {
    return range
        ? new Range(
              toPosition(range[0], lineCounter),
              toPosition(range[1], lineCounter),
          )
        : undefined;
}

function toPosition(offset: number, lineCounter: LineCounter) {
    const { line, col } = lineCounter.linePos(offset);
    return new Position(line - 1, col - 1);
}
