import { describe, expect, it } from "@jest/globals";
import {
    areAuthDefinitionsEquivalent,
    AuthDefinition,
    Position,
    Range,
} from "..";

describe("areAuthDefinitionsEquivalent", () => {
    it.each([
        ["no auth is defined", undefined, undefined],
        ["the auth is the same", createAuth(), createAuth()],
        [
            "both have no range",
            createAuth({ range: undefined }),
            createAuth({ range: undefined }),
        ],
    ])("returns true, if %s", (_, auth1, auth2) => {
        expect(areAuthDefinitionsEquivalent(auth1, auth2)).toBe(true);
    });

    it.each([
        ["one auth is missing", undefined],
        ["the mode differs", createAuth({ mode: "basic" })],
        ["the range differs", createAuth({ range: createRange(2) })],
        ["one range is missing", createAuth({ range: undefined })],
        [
            "the key of a field differs",
            createAuth({
                fields: [
                    { key: "a", value: "1" },
                    { key: "c", value: "2" },
                ],
            }),
        ],
        [
            "the value of a field differs",
            createAuth({
                fields: [
                    { key: "a", value: "1" },
                    { key: "b", value: "3" },
                ],
            }),
        ],
        [
            "a field is missing",
            createAuth({ fields: [{ key: "a", value: "1" }] }),
        ],
    ])("returns false in both directions, if %s", (_, changedAuth) => {
        expect(areAuthDefinitionsEquivalent(createAuth(), changedAuth)).toBe(
            false,
        );
        expect(areAuthDefinitionsEquivalent(changedAuth, createAuth())).toBe(
            false,
        );
    });
});

function createAuth(changes: Partial<AuthDefinition> = {}): AuthDefinition {
    return {
        mode: "bearer",
        range: createRange(1),
        fields: [
            { key: "a", value: "1" },
            { key: "b", value: "2" },
        ],
        ...changes,
    };
}

function createRange(line: number) {
    return new Range(new Position(line, 0), new Position(line, 6));
}
