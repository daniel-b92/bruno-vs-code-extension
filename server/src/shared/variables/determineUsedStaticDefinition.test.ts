import { describe, expect, it } from "@jest/globals";
import { BrunoVariableType, Position, Range } from "@global_shared";
import { createVariableReference } from "@global_shared/_testingUtils";
import { determineUsedStaticDefinition } from "./determineUsedStaticDefinition";

const request = scriptVariable(BrunoVariableType.Request, 0);
const nearFolder = scriptVariable(BrunoVariableType.Folder, 1);
const farFolder = scriptVariable(BrunoVariableType.Folder, 2);
const collection = scriptVariable(BrunoVariableType.Collection, 3);
const dev = {
    file: "/collection/environments/dev.bru",
    environmentName: "dev",
};
const base = {
    file: "/collection/environments/base.bru",
    environmentName: "base",
};
const global = { file: "/workspace/environments/global.yml" };

describe("determineUsedStaticDefinition", () => {
    it("prefers request over folder, environment, collection and global variables", () => {
        expect(determine([collection, farFolder, request])).toEqual({
            level: "request",
            definition: request,
        });
    });

    it("prefers the nearest folder over environment variables", () => {
        expect(determine([farFolder, nearFolder])).toEqual({
            level: "folder",
            definition: nearFolder,
        });
    });

    it("prefers the last definition if a file defines the variable multiple times", () => {
        const first = scriptVariable(BrunoVariableType.Request, 0, 1);
        const last = scriptVariable(BrunoVariableType.Request, 0, 2);

        expect(determine([first, last])).toEqual({
            level: "request",
            definition: last,
        });
    });

    it("prefers environment over collection and global variables", () => {
        expect(determine([collection])).toEqual({
            level: "environment",
            ...dev,
        });
    });

    it("prefers the configured environment over inherited ones", () => {
        expect(determine([], { environments: [base, dev] })).toEqual({
            level: "environment",
            ...dev,
        });
    });

    it("uses inherited environments", () => {
        expect(determine([collection], { environments: [base] })).toEqual({
            level: "environment",
            ...base,
        });
    });

    it("ignores environments that are not in the inheritance chain", () => {
        expect(determine([collection], { environmentChain: ["prod"] })).toEqual(
            { level: "collection", definition: collection },
        );
    });

    it("uses global variables if there is nothing else", () => {
        expect(determine([], { environments: [] })).toEqual({
            level: "global",
        });
    });

    it("depends on the environment without configured environment", () => {
        expect(
            determine([collection], { environmentChain: undefined }),
        ).toEqual({ level: "dependsOnEnvironment" });
    });

    it("does not depend on the environment for request and folder variables", () => {
        expect(
            determine([nearFolder], { environmentChain: undefined }),
        ).toEqual({ level: "folder", definition: nearFolder });
    });

    it("returns nothing without definitions", () => {
        expect(
            determineUsedStaticDefinition({
                scriptVariables: [],
                environmentMatches: [],
                globalEnvironmentMatches: [],
                environmentChain: undefined,
            }),
        ).toBeUndefined();
    });
});

function determine(
    definitions: ReturnType<typeof scriptVariable>[],
    options: {
        environments?: { file: string; environmentName: string }[];
        environmentChain?: string[];
    } = {},
) {
    return determineUsedStaticDefinition({
        scriptVariables: definitions.map((definition) => ({
            mostRelevantReference: definition,
            otherMatchingReferences: [],
        })),
        environmentMatches: options.environments ?? [dev],
        globalEnvironmentMatches: [global],
        environmentChain:
            "environmentChain" in options
                ? options.environmentChain
                : ["dev", "base"],
    });
}

function scriptVariable(
    variableType: BrunoVariableType,
    indirectionLevel: number,
    line = 0,
) {
    return {
        path: { absolute: "/collection", relativeToSourceFile: ".." },
        definingFile: "../collection.bru",
        sectionName: "vars:pre-request",
        indirectionLevel,
        reference: createVariableReference({
            variableType,
            variableNameRange: new Range(
                new Position(line, 0),
                new Position(line, 4),
            ),
        }),
    };
}
