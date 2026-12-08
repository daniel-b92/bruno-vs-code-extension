import { describe, expect, it } from "@jest/globals";
import { BrunoVariableType } from "@global_shared";
import { createVariableReference } from "@global_shared/_testingUtils";
import { determineUsedStaticDefinition } from "./determineUsedStaticDefinition";

const request = scriptVariable(BrunoVariableType.Request, 0);
const nearFolder = scriptVariable(BrunoVariableType.Folder, 1);
const farFolder = scriptVariable(BrunoVariableType.Folder, 2);
const collection = scriptVariable(BrunoVariableType.Collection, 3);
const dev = { file: "/collection/environments/dev.bru" };
const base = { file: "/collection/environments/base.bru" };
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

    it("prefers environment over collection and global variables", () => {
        expect(determine([collection])).toEqual({
            level: "environment",
            file: dev.file,
        });
    });

    it("prefers the configured environment over inherited ones", () => {
        expect(determine([], { environments: [base, dev] })).toEqual({
            level: "environment",
            file: dev.file,
        });
    });

    it("uses inherited environments", () => {
        expect(determine([collection], { environments: [base] })).toEqual({
            level: "environment",
            file: base.file,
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
        environments?: { file: string }[];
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
) {
    return {
        path: { absolute: "/collection", relativeToSourceFile: ".." },
        definingFile: "..",
        sectionName: "vars:pre-request",
        indirectionLevel,
        reference: createVariableReference({ variableType }),
    };
}
