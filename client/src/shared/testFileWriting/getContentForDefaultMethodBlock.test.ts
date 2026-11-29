import { describe, it, expect } from "@jest/globals";
import {
    AuthTypes,
    LineBreakType,
    MethodBlockBodies,
    RequestFileBlockName,
} from "@global_shared";
import { getContentForDefaultMethodBlock } from "./getContentForDefaultMethodBlock";

describe("getContentForDefaultMethodBlock", () => {
    it.each([
        "",
        "http://localhost:8080/users",
        "http://localhost/users/:id?name=&active=true",
        "{{baseUrl}}/users?token={{token}}",
    ])("writes the URL '%s' as it is", (url) => {
        expect(
            getContentForDefaultMethodBlock(
                "/collection/a.bru",
                RequestFileBlockName.Get,
                {
                    url,
                    body: MethodBlockBodies.None,
                    auth: AuthTypes.None,
                },
                LineBreakType.Lf,
            ),
        ).toBe(`get {\n  url: ${url}\n  body: none\n  auth: none\n}\n`);
    });
});
