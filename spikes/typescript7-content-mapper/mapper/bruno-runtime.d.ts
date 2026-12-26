// Minimal stand-in for the definitions that would be generated from `tsPlugin/src/runtimeDefinitions/`.
declare var bru: {
    getEnvVar(key: string): string;
    setVar(key: string, value: unknown): void;
};
declare var req: {
    getUrl(): string;
};
declare var res: {
    getStatus(): number;
};
declare var __dirname: string;
/** Wraps a code block, like in the plugin. */
declare function $bU(codeBlock: () => Promise<unknown>): void;
