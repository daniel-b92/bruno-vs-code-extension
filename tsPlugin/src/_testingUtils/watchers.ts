import type * as ts from "typescript/lib/tsserverlibrary";

export interface Watcher {
    path: string;
    recursive: boolean;
    callback: (changedFile: string) => void;
    closed: boolean;
}

export const directoryWatchers: Watcher[] = [];
export const fileWatchers: Watcher[] = [];
export const readDirectories: string[] = [];

export function addWatcher(
    watchers: Watcher[],
    watcher: Omit<Watcher, "closed">,
): ts.FileWatcher {
    const addedWatcher = { ...watcher, closed: false };
    watchers.push(addedWatcher);

    return {
        close: () => {
            addedWatcher.closed = true;
        },
    };
}

export function resetWatchers() {
    directoryWatchers.length = 0;
    fileWatchers.length = 0;
    readDirectories.length = 0;
}
