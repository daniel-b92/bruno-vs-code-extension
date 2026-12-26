import type * as ts from "typescript/lib/tsserverlibrary";

export const originalSnapshotGettersForHosts = new WeakMap<
    ts.LanguageServiceHost,
    (fileName: string) => ts.IScriptSnapshot | undefined
>();

export function getFileContent(
    info: ts.server.PluginCreateInfo,
    fileName: string,
) {
    const scriptSnapshot = info.languageServiceHost.getScriptSnapshot(fileName);

    if (scriptSnapshot) {
        return scriptSnapshot.getText(0, scriptSnapshot.getLength());
    } else {
        return info.languageServiceHost.readFile(fileName);
    }
}

/**
 * For `.bru` and Yaml files, the content returned by the language service host is masked (see `maskFilesWithCodeBlocksForTypescriptServer`).
 *
 * Only use this for files of the project. The Typescript server attaches all other files to the project when their snapshot is requested,
 * see `getOriginalContentOfFileFromAnyProject`.
 */
export function getOriginalFileContent(
    info: ts.server.PluginCreateInfo,
    fileName: string,
) {
    const getOriginalSnapshot = originalSnapshotGettersForHosts.get(
        info.languageServiceHost,
    );
    const scriptSnapshot = getOriginalSnapshot
        ? getOriginalSnapshot(fileName)
        : info.languageServiceHost.getScriptSnapshot(fileName);

    return scriptSnapshot
        ? scriptSnapshot.getText(0, scriptSnapshot.getLength())
        : info.languageServiceHost.readFile(fileName);
}

/**
 * Unlike `getOriginalFileContent`, this does not attach files of other projects to the project.
 * Otherwise, the Typescript server could use this project for them, although its program does not contain them (so that e.g. requesting diagnostics fails).
 */
export function getOriginalContentOfFileFromAnyProject(
    info: ts.server.PluginCreateInfo,
    fileName: string,
) {
    // The project is not set when the plugin is used without a Typescript server (e.g. in tests).
    if (!info.project) {
        return getOriginalFileContent(info, fileName);
    }

    // The plugin only masks the snapshots that are provided by the language service host.
    const scriptSnapshot = info.project.projectService
        .getScriptInfo(fileName)
        ?.getSnapshot();

    return scriptSnapshot?.getText(0, scriptSnapshot.getLength());
}
