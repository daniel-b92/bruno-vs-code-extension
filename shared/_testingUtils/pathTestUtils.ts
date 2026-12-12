import { resolve } from "path";

/**
 * Returns the segments as absolute path below the file system root, for fixtures of files that don't exist.
 * On Windows, it starts with a drive letter. Without it, the fixtures would not match the paths that are resolved by the production code.
 */
export function absolutePath(...segments: string[]) {
    return resolve("/", ...segments);
}
