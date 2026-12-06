export interface EnvironmentWithExtends {
    environmentName: string;
    item: { getExtends: () => string | undefined };
}

/** Returns the names of all environments that the given one extends, directly or indirectly (nearest parent first). Loops and unknown parents end the chain. */
export function getEnvironmentInheritanceChain(
    environments: EnvironmentWithExtends[],
    environmentName: string,
): string[] {
    const chain: string[] = [];
    const visited = new Set<string>([environmentName]);

    let currentEnvironmentName = environmentName;

    for (;;) {
        const extendsName = environments
            .find(({ environmentName: name }) => name == currentEnvironmentName)
            ?.item.getExtends();

        if (extendsName == undefined || visited.has(extendsName)) {
            break;
        }

        chain.push(extendsName);
        visited.add(extendsName);
        currentEnvironmentName = extendsName;
    }

    return chain;
}

/** Returns the names of the environments that directly extend the given one. */
export function getEnvironmentsExtending(
    environments: EnvironmentWithExtends[],
    environmentName: string,
): string[] {
    return environments
        .filter(({ item }) => item.getExtends() == environmentName)
        .map(({ environmentName: name }) => name);
}
