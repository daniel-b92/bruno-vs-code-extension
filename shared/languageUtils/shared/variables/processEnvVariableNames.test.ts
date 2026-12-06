import { describe, it, expect } from "@jest/globals";
import {
    getProcessEnvKeyFromVariableName,
    getProcessEnvVariableReferenceText,
} from "../../..";

describe("getProcessEnvKeyFromVariableName", () => {
    it.each([
        ["process.env.API_URL", "API_URL"],
        ["process.env.my-key", "my-key"],
        ["process.env['a.b']", "a.b"],
        ['process.env["a.b"]', "a.b"],
        ["process.env['KEY']", "KEY"],
    ])("returns the key for '%s'", (name, expectedKey) => {
        expect(getProcessEnvKeyFromVariableName(name)).toBe(expectedKey);
    });

    it.each([
        "process.env",
        "process.env.",
        "process.env.a.b",
        "process.env[]",
        "process.env['']",
        "process.env['a\"]",
        "process.env['a.b\"]",
        "process.envKEY",
        "process.env['a']x",
        "other.process.env.KEY",
        "myVar",
    ])("returns nothing for '%s'", (name) => {
        expect(getProcessEnvKeyFromVariableName(name)).toBeUndefined();
    });
});

describe("getProcessEnvVariableReferenceText", () => {
    it("uses the dot notation for simple keys", () => {
        expect(getProcessEnvVariableReferenceText("API_URL")).toBe(
            "process.env.API_URL",
        );
        expect(getProcessEnvVariableReferenceText("my-key")).toBe(
            "process.env.my-key",
        );
    });

    it("uses the bracket notation for keys with a dot", () => {
        expect(getProcessEnvVariableReferenceText("a.b")).toBe(
            "process.env['a.b']",
        );
    });

    it("uses the given quote for the bracket notation", () => {
        expect(getProcessEnvVariableReferenceText("a.b", '"')).toBe(
            'process.env["a.b"]',
        );
        expect(getProcessEnvVariableReferenceText("A", '"')).toBe(
            "process.env.A",
        );
    });

    it("creates text that resolves to the same key", () => {
        for (const quote of ["'", '"'] as const) {
            for (const key of ["A", "a.b", "my-key", "x.y.z"]) {
                expect(
                    getProcessEnvKeyFromVariableName(
                        getProcessEnvVariableReferenceText(key, quote),
                    ),
                ).toBe(key);
            }
        }
    });
});
