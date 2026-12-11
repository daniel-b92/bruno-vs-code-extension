import {
    BrunoAppFile,
    BrunoEnvironmentFile,
    BrunoFileType,
    BrunoRequestFile,
    ParsedEnvironmentVariable,
    TextDocumentHelper,
    getFileContent,
    parseInfoFromYamlFile,
    parseYamlEnvironmentFile,
} from "../../..";

export async function createYamlRequestFileInstance(path: string) {
    const content = await getFileContent(path);

    if (content === undefined) {
        return undefined;
    }

    const infoProperties = parseInfoFromYamlFile(
        new TextDocumentHelper(content),
        BrunoFileType.RequestFile,
    ).result?.properties;

    return new BrunoRequestFile(
        path,
        infoProperties?.sequence?.value,
        infoProperties?.tags?.value.map(({ value }) => value),
    );
}

export async function getSequenceAndTagsFromYamlFolderSettingsFile(
    path: string,
) {
    const content = await getFileContent(path);

    if (content === undefined) {
        return { sequence: undefined, tags: undefined };
    }

    const infoProperties = parseInfoFromYamlFile(
        new TextDocumentHelper(content),
        BrunoFileType.FolderSettingsFile,
    ).result?.properties;

    return {
        sequence: infoProperties?.sequence?.value,
        tags: infoProperties?.tags?.value.map(({ value }) => value),
    };
}

export async function createYamlAppFileInstance(path: string) {
    const content = await getFileContent(path);

    return new BrunoAppFile(
        path,
        content === undefined
            ? undefined
            : parseInfoFromYamlFile(
                  new TextDocumentHelper(content),
                  BrunoFileType.AppFile,
              ).result?.properties.sequence?.value,
    );
}

export async function createYamlEnvironmentFileInstance(path: string) {
    const content = await getFileContent(path);

    if (content === undefined) {
        return new BrunoEnvironmentFile(path, []);
    }

    const properties = parseYamlEnvironmentFile(new TextDocumentHelper(content))
        .result?.properties;

    return new BrunoEnvironmentFile(
        path,
        mapEnvironmentVariables(properties?.variables?.enabled ?? []),
        properties?.extends?.value,
    );
}

/**
 * Creates an environment file for a global environment (`<workspace>/environments/<name>.yml` of a Bruno workspace).
 *
 * @returns `undefined` if the file cannot be read (e.g. because it does not exist anymore).
 */
export async function createGlobalEnvironmentFileInstance(path: string) {
    const content = await getFileContent(path);

    if (content === undefined) {
        return undefined;
    }

    const properties = parseYamlEnvironmentFile(new TextDocumentHelper(content))
        .result?.properties;

    return new BrunoEnvironmentFile(
        path,
        mapEnvironmentVariables(properties?.variables?.enabled ?? []),
        properties?.extends?.value,
    );
}

/** Secret variables are kept by name, but their values are never stored (even if the file contains one). */
function mapEnvironmentVariables(variables: ParsedEnvironmentVariable[]) {
    return variables.flatMap((variable) => {
        const {
            properties: { name, secret },
        } = variable;

        return secret.effectiveValue && name
            ? [
                  {
                      key: name.value,
                      keyRange: name.valueRange,
                      value: "",
                      valueRange: name.valueRange,
                      secret: true as const,
                  },
              ]
            : mapEnvironmentVariable(variable);
    });
}

function mapEnvironmentVariable({ properties }: ParsedEnvironmentVariable) {
    const { name, value } = properties;

    if (!name || !value) {
        // E.g. secret variables do not have any value.
        return [];
    }

    const valueData = "properties" in value ? value.properties.data : value;

    return valueData
        ? [
              {
                  key: name.value,
                  keyRange: name.valueRange,
                  value: valueData.value,
                  valueRange: valueData.valueRange,
              },
          ]
        : [];
}
