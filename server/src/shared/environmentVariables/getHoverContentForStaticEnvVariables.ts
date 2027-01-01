import { parse } from "path";
import { Range } from "@global_shared";
import { wrapInCodeSpan } from "../markdown/wrapInCodeSpan";

export function getHoverContentForStaticEnvVariables(
    matches: {
        file: string;
        matchingVariables: {
            key: string;
            keyRange: Range;
            value: string;
            valueRange: Range;
            /** The value of secret variables is never shown. */
            secret?: true;
        }[];
        isConfiguredEnv: boolean;
        inheritedByEnvironmentName?: string;
        /** If set for any match, an additional column for the collection (or the Bruno workspace, for global environments) is shown. */
        collectionName?: string;
    }[],
    options?: {
        /** For the global environments of a Bruno workspace. No environment can be configured for them, since all of them are treated equally. */
        isGlobal?: boolean;
    },
) {
    const isGlobal = options?.isGlobal ?? false;
    if (matches.length == 0) {
        return undefined;
    }

    const showCollectionColumn = matches.some(
        ({ collectionName }) => collectionName !== undefined,
    );
    const scopeColumn = showCollectionColumn
        ? ` ${isGlobal ? "workspace" : "collection"} |`
        : "";
    const scopeColumnSeparator = showCollectionColumn
        ? " :----------------: |"
        : "";
    const configuredColumn = isGlobal ? "" : " configured |";
    const configuredColumnSeparator = isGlobal ? "" : " :----------------: |";
    const tableHeader = `| value |${scopeColumn} environment |${configuredColumn}
| :--------------- |${scopeColumnSeparator} :----------------: |${configuredColumnSeparator} ${getLineBreak()}`;

    return (
        isGlobal
            ? "**Global environment variable definitions:**"
            : "**Persistent environment variable references:**"
    ).concat(
        getLineBreak(),
        tableHeader,
        matches
            .map(
                ({
                    file,
                    matchingVariables,
                    isConfiguredEnv,
                    inheritedByEnvironmentName,
                    collectionName,
                }) => {
                    const environmentName = parse(file).name;
                    const environmentColumnText = inheritedByEnvironmentName
                        ? `${environmentName} (inherited by '${inheritedByEnvironmentName}')`
                        : environmentName;

                    return matchingVariables
                        .map(
                            ({ value, secret }) =>
                                `| ${secret ? "_secret_" : escapeTableCell(wrapInCodeSpan(value))} | ${showCollectionColumn ? `${escapeTableCell(wrapInCodeSpan(collectionName ?? ""))} | ` : ""}${escapeTableCell(wrapInCodeSpan(environmentColumnText))} |${isGlobal ? "" : ` ${isConfiguredEnv ? "&#x2611;" : "-"} |`}`,
                        )
                        .join(getLineBreak());
                },
            )
            .join(getLineBreak()),
    );
}

function getLineBreak() {
    return "\n";
}

function escapeTableCell(text: string) {
    return text.replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
}
