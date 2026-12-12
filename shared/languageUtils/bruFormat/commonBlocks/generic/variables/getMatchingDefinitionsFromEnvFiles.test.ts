import { describe, it, expect } from "@jest/globals";
import { CollectionFormat } from "../../../../../baseModel/interfaces";
import {
    createBrunoWorkspace,
    createCollectionWithEnvironments,
    absolutePath,
} from "../../../../../_testingUtils";
import { getMatchingDefinitionsFromEnvFiles } from "./getMatchingDefinitionsFromEnvFiles";

describe("getMatchingDefinitionsFromEnvFiles", () => {
    it("does not mark a match as inherited when it is the configured environment itself", () => {
        const collection = createCollectionWithEnvironments(
            [
                {
                    name: "Dev",
                    variables: [{ key: "token", value: "dev-token" }],
                },
            ],
            CollectionFormat.Bru,
        );

        const result = getMatchingDefinitionsFromEnvFiles(
            collection,
            undefined,
            "Dev",
        );

        expect(result).toEqual([
            expect.objectContaining({
                isConfiguredEnv: true,
                inheritedByEnvironmentName: undefined,
            }),
        ]);
    });

    it("marks a match as inherited when it comes from an ancestor of the configured environment", () => {
        const collection = createCollectionWithEnvironments(
            [
                {
                    name: "Base",
                    variables: [{ key: "token", value: "base-token" }],
                },
                { name: "Dev", extends: "Base" },
            ],
            CollectionFormat.Bru,
        );

        const result = getMatchingDefinitionsFromEnvFiles(
            collection,
            undefined,
            "Dev",
        );

        expect(result).toEqual([
            expect.objectContaining({
                file: absolutePath("collection/environments/Base.bru"),
                isConfiguredEnv: false,
                inheritedByEnvironmentName: "Dev",
            }),
        ]);
    });

    it("does not mark a match as inherited when it comes from an unrelated environment", () => {
        const collection = createCollectionWithEnvironments(
            [
                { name: "Dev" },
                {
                    name: "Other",
                    variables: [{ key: "token", value: "other-token" }],
                },
            ],
            CollectionFormat.Bru,
        );

        const result = getMatchingDefinitionsFromEnvFiles(
            collection,
            undefined,
            "Dev",
        );

        expect(result).toEqual([
            expect.objectContaining({
                file: absolutePath("collection/environments/Other.bru"),
                isConfiguredEnv: false,
                inheritedByEnvironmentName: undefined,
            }),
        ]);
    });

    it("does not mark anything as inherited when no environment is configured", () => {
        const collection = createCollectionWithEnvironments(
            [
                {
                    name: "Base",
                    variables: [{ key: "token", value: "base-token" }],
                },
                { name: "Dev", extends: "Base" },
            ],
            CollectionFormat.Bru,
        );

        const result = getMatchingDefinitionsFromEnvFiles(collection);

        expect(
            result.every(
                ({ inheritedByEnvironmentName }) =>
                    inheritedByEnvironmentName == undefined,
            ),
        ).toBe(true);
    });

    it("returns the matching variables of the global environments of a Bruno workspace, including secret ones", () => {
        const workspace = createBrunoWorkspace({
            globalEnvironments: [
                {
                    name: "dev",
                    variables: [
                        { key: "token", value: "dev-token" },
                        { key: "other", value: "x" },
                    ],
                },
                {
                    name: "prod",
                    variables: [{ key: "token", secret: true }],
                },
            ],
        });

        const result = getMatchingDefinitionsFromEnvFiles(workspace, "token");

        expect(
            result.map(({ file, matchingVariables, isConfiguredEnv }) => ({
                file,
                values: matchingVariables.map(({ value, secret }) => ({
                    value,
                    secret,
                })),
                isConfiguredEnv,
            })),
        ).toEqual([
            {
                file: absolutePath("workspace/environments/dev.yml"),
                values: [{ value: "dev-token", secret: undefined }],
                isConfiguredEnv: false,
            },
            {
                file: absolutePath("workspace/environments/prod.yml"),
                values: [{ value: "", secret: true }],
                isConfiguredEnv: false,
            },
        ]);
    });

    it("resolves the inheritance of global environments if one is configured", () => {
        const workspace = createBrunoWorkspace({
            globalEnvironments: [
                { name: "base", variables: [{ key: "token", value: "b" }] },
                { name: "dev", extends: "base" },
            ],
        });

        const result = getMatchingDefinitionsFromEnvFiles(
            workspace,
            "token",
            "dev",
        );

        expect(result).toEqual([
            expect.objectContaining({
                file: absolutePath("workspace/environments/base.yml"),
                inheritedByEnvironmentName: "dev",
            }),
        ]);
    });

    it("returns nothing for a Bruno workspace without global environments", () => {
        expect(
            getMatchingDefinitionsFromEnvFiles(createBrunoWorkspace()),
        ).toEqual([]);
    });
});
