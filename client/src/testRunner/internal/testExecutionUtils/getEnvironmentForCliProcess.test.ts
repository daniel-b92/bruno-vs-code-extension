import { describe, expect, it } from "@jest/globals";
import { getEnvironmentForCliProcess } from "./getEnvironmentForCliProcess";

describe("getEnvironmentForCliProcess", () => {
    it("should force colors and keep the other variables if the user did not decide about colors", () => {
        expect(getEnvironmentForCliProcess({ PATH: "/usr/bin" })).toEqual({
            PATH: "/usr/bin",
            FORCE_COLOR: "1",
        });
    });

    it.each(["0", "3", ""])(
        "should keep the value '%s' that the user set for FORCE_COLOR",
        (value) => {
            expect(getEnvironmentForCliProcess({ FORCE_COLOR: value })).toEqual(
                { FORCE_COLOR: value },
            );
        },
    );

    it.each(["1", ""])(
        "should not force colors if NO_COLOR is set to '%s'",
        (value) => {
            expect(getEnvironmentForCliProcess({ NO_COLOR: value })).toEqual({
                NO_COLOR: value,
            });
        },
    );

    it("should not change the passed environment", () => {
        const baseEnvironment = { PATH: "/usr/bin" };

        getEnvironmentForCliProcess(baseEnvironment);

        expect(baseEnvironment).toEqual({ PATH: "/usr/bin" });
    });
});
