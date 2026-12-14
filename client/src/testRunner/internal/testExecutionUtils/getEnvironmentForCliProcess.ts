/**
 * The Bruno CLI only prints colors if its output is a terminal, or if `FORCE_COLOR` is set.
 * The test run output renders ANSI colors, so they are forced unless the user decided otherwise.
 */
export function getEnvironmentForCliProcess(
    baseEnvironment: NodeJS.ProcessEnv,
): NodeJS.ProcessEnv {
    if ("FORCE_COLOR" in baseEnvironment || "NO_COLOR" in baseEnvironment) {
        return { ...baseEnvironment };
    }
    return { ...baseEnvironment, FORCE_COLOR: "1" };
}
