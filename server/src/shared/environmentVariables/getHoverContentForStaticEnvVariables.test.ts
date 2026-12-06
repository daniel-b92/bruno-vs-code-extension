import { describe, it, expect } from "@jest/globals";
import { getDummyRange } from "@global_shared/_testingUtils";
import { getHoverContentForStaticEnvVariables } from "./getHoverContentForStaticEnvVariables";

describe("getHoverContentForStaticEnvVariables", () => {
    it("returns undefined when there are no matches", () => {
        expect(getHoverContentForStaticEnvVariables([])).toBeUndefined();
    });

    it("does not mention inheritance for a match from the configured environment itself", () => {
        const result = getHoverContentForStaticEnvVariables([
            {
                file: "/collection/environments/Dev.bru",
                matchingVariables: [getVariable("dev-value")],
                isConfiguredEnv: true,
            },
        ]);

        expect(result).toContain("| `dev-value` | `Dev` | &#x2611; |");
        expect(result).not.toContain("inherited");
    });

    it("mentions the environment inheriting the variable for an inherited match", () => {
        const result = getHoverContentForStaticEnvVariables([
            {
                file: "/collection/environments/Base.bru",
                matchingVariables: [getVariable("base-value")],
                isConfiguredEnv: false,
                inheritedByEnvironmentName: "Dev",
            },
        ]);

        expect(result).toContain(
            "| `base-value` | `Base (inherited by 'Dev')` | - |",
        );
    });

    it("does not mention inheritance for an unrelated environment", () => {
        const result = getHoverContentForStaticEnvVariables([
            {
                file: "/collection/environments/Other.bru",
                matchingVariables: [getVariable("other-value")],
                isConfiguredEnv: false,
            },
        ]);

        expect(result).toContain("| `other-value` | `Other` | - |");
        expect(result).not.toContain("inherited");
    });

    it("shows a collection column if the matches are assigned to collections", () => {
        const result = getHoverContentForStaticEnvVariables([
            {
                file: "/colA/environments/Dev.bru",
                matchingVariables: [getVariable("a-value")],
                isConfiguredEnv: true,
                collectionName: "colA",
            },
            {
                file: "/colB/environments/Base.bru",
                matchingVariables: [getVariable("b-value")],
                isConfiguredEnv: false,
                inheritedByEnvironmentName: "Dev",
                collectionName: "colB",
            },
        ]);

        expect(result).toContain(
            "| value | collection | environment | configured |",
        );
        expect(result).toContain("| `a-value` | `colA` | `Dev` | &#x2611; |");
        expect(result).toContain(
            "| `b-value` | `colB` | `Base (inherited by 'Dev')` | - |",
        );
    });

    it("escapes a value containing a backtick so the code span isn't broken", () => {
        const result = getHoverContentForStaticEnvVariables([
            {
                file: "/collection/environments/Dev.bru",
                matchingVariables: [getVariable("has`backtick")],
                isConfiguredEnv: true,
            },
        ]);

        expect(result).toContain("| ``has`backtick`` | `Dev` | &#x2611; |");
    });
});

describe("getHoverContentForStaticEnvVariables for global environments", () => {
    const options = { isGlobal: true };

    it("uses its own heading and has no column for the configured environment", () => {
        const result = getHoverContentForStaticEnvVariables(
            [
                {
                    file: "/workspace/environments/dev.yml",
                    matchingVariables: [getVariable("dev-value")],
                    isConfiguredEnv: false,
                },
            ],
            options,
        );

        expect(result).toContain(
            "**Global environment variable definitions:**",
        );
        expect(result).toContain("| value | environment |");
        expect(result).toContain("| `dev-value` | `dev` |");
        expect(result).not.toContain("configured");
        expect(result).not.toContain("Persistent environment variable");
    });

    it("shows secret variables without their value", () => {
        const result = getHoverContentForStaticEnvVariables(
            [
                {
                    file: "/workspace/environments/dev.yml",
                    matchingVariables: [
                        { ...getVariable("must-not-be-shown"), secret: true },
                    ],
                    isConfiguredEnv: false,
                },
            ],
            options,
        );

        expect(result).toContain("| _secret_ | `dev` |");
        expect(result).not.toContain("must-not-be-shown");
    });

    it("shows a workspace column if the matches are assigned to Bruno workspaces", () => {
        const result = getHoverContentForStaticEnvVariables(
            [
                {
                    file: "/workspace/environments/dev.yml",
                    matchingVariables: [getVariable("dev-value")],
                    isConfiguredEnv: false,
                    collectionName: "My workspace",
                },
            ],
            options,
        );

        expect(result).toContain("| value | workspace | environment |");
        expect(result).toContain("| `dev-value` | `My workspace` | `dev` |");
    });
});

function getVariable(value: string) {
    const dummyRange = getDummyRange();
    return {
        key: "key",
        value,
        keyRange: dummyRange,
        valueRange: dummyRange,
    };
}
