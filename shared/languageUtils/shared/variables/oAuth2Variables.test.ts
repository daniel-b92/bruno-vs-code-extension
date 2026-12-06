import { describe, expect, it } from "@jest/globals";
import {
    getOAuth2TokenIdFromVariableName,
    getOAuth2VariableName,
} from "./oAuth2Variables";

describe("oAuth2Variables", () => {
    it("builds the variable name", () => {
        expect(getOAuth2VariableName("my-id", "access_token")).toBe(
            "$oauth2.my-id.access_token",
        );
    });

    describe("getOAuth2TokenIdFromVariableName", () => {
        it("finds the known ID for any field", () => {
            expect(
                getOAuth2TokenIdFromVariableName("$oauth2.a.something_else", [
                    "b",
                    "a",
                ]),
            ).toBe("a");
        });

        it("supports IDs with dots and prefers the longest match", () => {
            expect(
                getOAuth2TokenIdFromVariableName("$oauth2.my.id.access_token", [
                    "my",
                    "my.id",
                ]),
            ).toBe("my.id");
        });

        it.each([
            ["$oauth2.unknown.access_token"],
            ["$oauth2.a"],
            ["$oauth2.a."],
            ["$oauth2.ab.access_token"],
            ["oauth2.a.access_token"],
        ])("returns undefined for '%s'", (name) => {
            expect(
                getOAuth2TokenIdFromVariableName(name, ["a"]),
            ).toBeUndefined();
        });
    });
});
