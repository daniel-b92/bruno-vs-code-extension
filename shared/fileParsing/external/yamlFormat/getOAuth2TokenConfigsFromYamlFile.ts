import { isMap, isScalar, LineCounter, YAMLMap } from "yaml";
import {
    AuthType,
    BrunoFileType,
    ItemType,
    OAuth2AuthProperty,
    OAuth2Flow,
    OAuth2TokenConfig,
    OAuth2TokenConfigProperty,
    Position,
    Range,
    TextDocumentHelper,
} from "../../..";
import { ParsedYamlDocument, parseYamlDocument } from "./parseYamlDocument";

const REQUEST_TYPE_KEYS = ["http", "graphql", "websocket"];

/**
 * Navigates the document without the validating parse, so that syntax errors and unrelated invalid values are tolerated.
 *
 * Only `oauth2` auth maps with a known `flow` and a non-empty `tokenConfig.id` contribute. Bruno doesn't set a token ID otherwise.
 * The ID is used as is (unlike in Bru files, where Bruno trims the values).
 */
export function getOAuth2TokenConfigsFromYamlFile(
    docHelper: TextDocumentHelper,
    itemType: ItemType,
    /** If defined, it is used instead of parsing the text again. It needs to be the parsed text of the given document helper. */
    alreadyParsed?: ParsedYamlDocument,
): OAuth2TokenConfig[] {
    const { document, lineCounter } =
        alreadyParsed ?? parseYamlDocument(docHelper.getText());
    const { contents } = document;

    if (!isMap(contents)) {
        return [];
    }

    const authMaps: { auth: YAMLMap; sectionName: string }[] = [];

    switch (itemType) {
        case BrunoFileType.RequestFile:
            for (const key of REQUEST_TYPE_KEYS) {
                const auth = contents.getIn([key, "auth"], true);
                if (isMap(auth)) {
                    authMaps.push({ auth, sectionName: `${key}.auth` });
                }
            }
            break;
        case BrunoFileType.FolderSettingsFile:
        case BrunoFileType.CollectionSettingsFile: {
            const auth = contents.getIn(["request", "auth"], true);
            if (isMap(auth)) {
                authMaps.push({ auth, sectionName: "request.auth" });
            }
            break;
        }
    }

    return authMaps.flatMap(({ auth, sectionName }) => {
        const idNode = getIdNodeIfOAuth2(auth);

        return idNode?.range
            ? [
                  {
                      tokenId: String(idNode.value),
                      range: getRangeOfValue(idNode.range, lineCounter),
                      sectionName,
                  },
              ]
            : [];
    });
}

function getIdNodeIfOAuth2(auth: YAMLMap) {
    const flow = auth.get(OAuth2AuthProperty.Flow);

    if (
        auth.get(OAuth2AuthProperty.Type) != AuthType.Oauth2 ||
        !(Object.values(OAuth2Flow) as unknown[]).includes(flow)
    ) {
        return undefined;
    }

    const idNode = auth.getIn(
        [OAuth2AuthProperty.TokenConfig, OAuth2TokenConfigProperty.Id],
        true,
    );

    return isScalar(idNode) &&
        typeof idNode.value == "string" &&
        idNode.value != ""
        ? idNode
        : undefined;
}

function getRangeOfValue(
    [start, end]: [number, number, number],
    lineCounter: LineCounter,
) {
    return new Range(
        toPosition(start, lineCounter),
        toPosition(end, lineCounter),
    );
}

function toPosition(offset: number, lineCounter: LineCounter) {
    const { line, col } = lineCounter.linePos(offset);
    return new Position(line - 1, col - 1);
}
