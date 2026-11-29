import { describe, it, expect } from "@jest/globals";
import { LineBreakType } from "@global_shared";
import { getContentForUrlParamsBlocks } from "./getContentForUrlParamsBlocks";

describe("getContentForUrlParamsBlocks", () => {
    it.each(["", "http://localhost:8080/users", "{{baseUrl}}", "/users?"])(
        "returns no blocks for the URL '%s' without params",
        (url) => {
            expect(getBlocks(url)).toEqual([]);
        },
    );

    it("returns a block for the query params, keeping empty values and variables", () => {
        expect(
            getBlocks("{{baseUrl}}/users?name=&flag&token={{token}}&q=a=b"),
        ).toEqual([
            "params:query {\n  name: \n  flag: \n  token: {{token}}\n  q: a=b\n}\n",
        ]);
    });

    it("returns a block for the path params with empty values and without duplicates", () => {
        expect(getBlocks("{{baseUrl}}/users/:id/posts/:postId/:id")).toEqual([
            "params:path {\n  id: \n  postId: \n}\n",
        ]);
    });

    it("returns the query params block before the path params block", () => {
        expect(getBlocks("http://localhost/users/:id?active=true")).toEqual([
            "params:query {\n  active: true\n}\n",
            "params:path {\n  id: \n}\n",
        ]);
    });
});

function getBlocks(url: string) {
    return getContentForUrlParamsBlocks(
        "/collection/a.bru",
        url,
        LineBreakType.Lf,
    );
}
