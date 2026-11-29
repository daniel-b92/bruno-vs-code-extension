import { describe, it, expect } from "@jest/globals";
import { getYamlParamsForUrl } from "./getYamlParamsForUrl";

describe("getYamlParamsForUrl", () => {
    it.each(["", "http://localhost:8080/users", "{{baseUrl}}", "/users?"])(
        "returns no params property for the URL '%s' without params",
        (url) => {
            expect(getYamlParamsForUrl(url)).toEqual({});
        },
    );

    it("returns query params before path params, keeping empty values and variables", () => {
        expect(
            getYamlParamsForUrl("{{baseUrl}}/users/:id?name=&token={{token}}"),
        ).toEqual({
            params: [
                { name: "name", value: "", type: "query" },
                { name: "token", value: "{{token}}", type: "query" },
                { name: "id", value: "", type: "path" },
            ],
        });
    });
});
