import { extname } from "path";

export function hasEmbeddedCodeBlocks(fileName: string) {
    return isBruFile(fileName) || isYamlFile(fileName);
}

export function isBruFile(fileName: string) {
    return extname(fileName) == ".bru";
}

export function isYamlFile(fileName: string) {
    return [".yml", ".yaml"].includes(extname(fileName));
}

/**
 * Whether VS Code uses the language `yaml` for the file by default.
 * The language of a file is not known to the Typescript server, so files that only get it via settings (or untitled files) are not included.
 * Like in VS Code, the case of the extension does not matter.
 */
export function hasExtensionOfYamlLanguage(fileName: string) {
    return [
        ".yml",
        ".yaml",
        ".eyaml",
        ".eyml",
        ".cff",
        ".yaml-tmlanguage",
        ".yaml-tmpreferences",
        ".yaml-tmtheme",
        ".winget",
    ].includes(extname(fileName).toLowerCase());
}

export function isJsFile(fileName: string) {
    return extname(fileName) == ".js";
}
