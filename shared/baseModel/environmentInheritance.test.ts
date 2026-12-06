import { describe, it, expect } from "@jest/globals";
import {
    EnvironmentWithExtends,
    getEnvironmentInheritanceChain,
    getEnvironmentsExtending,
} from "./environmentInheritance";

function env(environmentName: string, extendsName?: string) {
    return {
        environmentName,
        item: { getExtends: () => extendsName },
    } as EnvironmentWithExtends;
}

describe("environment inheritance", () => {
    describe("getEnvironmentInheritanceChain", () => {
        it("should return the parents, nearest first", () => {
            const environments = [env("a", "b"), env("b", "c"), env("c")];

            expect(getEnvironmentInheritanceChain(environments, "a")).toEqual([
                "b",
                "c",
            ]);
        });

        it("should return an empty chain without parent", () => {
            expect(getEnvironmentInheritanceChain([env("a")], "a")).toEqual([]);
        });

        it("should stop at loops", () => {
            const environments = [env("a", "b"), env("b", "a")];

            expect(getEnvironmentInheritanceChain(environments, "a")).toEqual([
                "b",
            ]);
        });

        it("should include an unknown parent, but not go beyond it", () => {
            expect(
                getEnvironmentInheritanceChain([env("a", "missing")], "a"),
            ).toEqual(["missing"]);
        });
    });

    describe("getEnvironmentsExtending", () => {
        it("should return the direct children only", () => {
            const environments = [
                env("a", "base"),
                env("b", "a"),
                env("c", "base"),
                env("base"),
            ];

            expect(getEnvironmentsExtending(environments, "base")).toEqual([
                "a",
                "c",
            ]);
        });
    });
});
