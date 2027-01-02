import { describe, it, expect } from "@jest/globals";
import {
    applyTextEdits,
    getYamlHttpRequestFile,
    pathParam,
    queryParam,
} from "@global_shared/_testingUtils";
import { runUpdatesOnWillSave } from "./runUpdatesOnWillSave";

describe("runUpdatesOnWillSave", () => {
    describe("query params", () => {
        it("updates 'params' if only the URL was modified", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com?a=1",
                [queryParam("a", "1")],
            );
            const current = getYamlHttpRequestFile(
                "https://example.com?a=1&b=2",
                [queryParam("a", "1")],
            );

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com?a=1&b=2", [
                    queryParam("a", "1"),
                    queryParam("b", "2"),
                ]),
            );
        });

        it("adds the 'params' key if params were pasted into the URL of a request without params", () => {
            const lastSaved = getYamlHttpRequestFile("https://example.com");
            const current = getYamlHttpRequestFile(
                "https://example.com?a=1&b=2",
            );

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com?a=1&b=2", [
                    queryParam("a", "1"),
                    queryParam("b", "2"),
                ]),
            );
        });

        it("removes the 'params' key if all params were removed from the URL", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com?a=1",
                [queryParam("a", "1")],
            );
            const current = getYamlHttpRequestFile("https://example.com", [
                queryParam("a", "1"),
            ]);

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com"),
            );
        });

        it("updates the URL if only 'params' was modified", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com?a=1",
                [queryParam("a", "1")],
            );
            const current = getYamlHttpRequestFile("https://example.com?a=1", [
                queryParam("a", "1"),
                queryParam("b", "2"),
            ]);

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com?a=1&b=2", [
                    queryParam("a", "1"),
                    queryParam("b", "2"),
                ]),
            );
        });

        it("removes the query params from the URL if 'params' was removed", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com?a=1",
                [queryParam("a", "1")],
            );
            const current = getYamlHttpRequestFile("https://example.com?a=1");

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com"),
            );
        });

        it("changes nothing if both the URL and 'params' were modified", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com?a=1",
                [queryParam("a", "1")],
            );
            const current = getYamlHttpRequestFile(
                "https://example.com?a=1&b=2",
                [queryParam("a", "1"), queryParam("c", "3")],
            );

            expect(save(lastSaved, current)).toEqual(current);
        });

        it("changes nothing if neither the URL nor 'params' were modified", () => {
            const content = getYamlHttpRequestFile("https://example.com?a=1", [
                queryParam("a", "1"),
            ]);

            expect(save(content, content)).toEqual(content);
        });

        it("keeps a pre-existing mismatch if neither side was modified", () => {
            const content = getYamlHttpRequestFile("https://example.com?a=1", [
                queryParam("b", "2"),
            ]);

            expect(save(content, content)).toEqual(content);
        });

        it("keeps disabled entries when updating 'params'", () => {
            const lastSaved = getYamlHttpRequestFile("https://example.com", [
                queryParam("c", "3", true),
            ]);
            const current = getYamlHttpRequestFile("https://example.com?a=1", [
                queryParam("c", "3", true),
            ]);

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com?a=1", [
                    queryParam("c", "3", true),
                    queryParam("a", "1"),
                ]),
            );
        });

        it("ignores changes to disabled entries", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com?a=1",
                [queryParam("a", "1"), queryParam("c", "3", true)],
            );
            const current = getYamlHttpRequestFile("https://example.com?a=1", [
                queryParam("a", "1"),
                queryParam("c", "4", true),
            ]);

            expect(save(lastSaved, current)).toEqual(current);
        });

        it("replaces the existing enabled entries in place and keeps other entries", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com?a=1",
                [queryParam("a", "1"), pathParam("id")],
            );
            const current = getYamlHttpRequestFile(
                "https://example.com/:id?b=2",
                [queryParam("a", "1"), pathParam("id")],
            );

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com/:id?b=2", [
                    queryParam("b", "2"),
                    pathParam("id"),
                ]),
            );
        });

        it("keeps numeric values as strings", () => {
            const lastSaved = getYamlHttpRequestFile("https://example.com");
            const current = getYamlHttpRequestFile(
                "https://example.com?page=1",
            );

            expect(save(lastSaved, current)).toContain('value: "1"');
        });

        it("updates a quoted URL and keeps the quotes", () => {
            const lastSaved = getYamlHttpRequestFile('"https://example.com"');
            const current = getYamlHttpRequestFile('"https://example.com"', [
                queryParam("a", "1"),
            ]);

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile('"https://example.com?a=1"', [
                    queryParam("a", "1"),
                ]),
            );
        });

        it("updates a single-quoted URL and keeps the quotes", () => {
            const lastSaved = getYamlHttpRequestFile("'https://example.com'");
            const current = getYamlHttpRequestFile("'https://example.com'", [
                queryParam("a", "1"),
            ]);

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("'https://example.com?a=1'", [
                    queryParam("a", "1"),
                ]),
            );
        });

        it("quotes the URL if it is no longer valid as plain scalar", () => {
            const lastSaved = getYamlHttpRequestFile("https://example.com");
            const current = getYamlHttpRequestFile("https://example.com", [
                queryParam("a", "b: c"),
            ]);

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile('"https://example.com?a=b: c"', [
                    queryParam("a", "b: c"),
                ]),
            );
        });

        it("keeps CRLF line breaks", () => {
            const lastSaved = getYamlHttpRequestFile("https://example.com");
            const current = getYamlHttpRequestFile("https://example.com?a=1");

            expect(save(toCrlf(lastSaved), toCrlf(current))).toEqual(
                toCrlf(
                    getYamlHttpRequestFile("https://example.com?a=1", [
                        queryParam("a", "1"),
                    ]),
                ),
            );
        });

        it("adds entries if the file does not end with a line break", () => {
            const lastSaved = getYamlHttpRequestFile("https://example.com", [
                queryParam("a", "1"),
            ]).trimEnd();
            const current = lastSaved.replace(
                "example.com",
                "example.com?a=1&b=2",
            );

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com?a=1&b=2", [
                    queryParam("a", "1"),
                    queryParam("b", "2"),
                ]).trimEnd(),
            );
        });

        it("changes nothing if 'params' is a flow sequence", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com",
            ).concat("  params: []\n");
            const current = lastSaved.replace("example.com", "example.com?a=1");

            expect(save(lastSaved, current)).toEqual(current);
        });

        it("changes nothing if the 'http' section is a flow map", () => {
            const content = (url: string) =>
                `info:\n  name: request\n  type: http\n  seq: 1\n\nhttp: { method: GET, url: ${url} }\n`;

            expect(
                save(
                    content("https://example.com"),
                    content("https://example.com?a=1"),
                ),
            ).toEqual(content("https://example.com?a=1"));
        });

        it("changes nothing if 'params' contains an invalid entry", () => {
            const invalidEntry = "    - value: x\n      type: query\n";
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com",
            ).concat(`  params:\n${invalidEntry}`);
            const current = lastSaved.replace("example.com", "example.com?a=1");

            expect(save(lastSaved, current)).toEqual(current);
        });

        it.each(["6", "true", "null", "[a]"])(
            "changes nothing if the value of a query param is not a string: %s",
            (value) => {
                const lastSaved = getYamlHttpRequestFile(
                    "https://example.com?id=5",
                    [queryParam("id", "5")],
                );
                const invalidParams = lastSaved.replace(
                    'value: "5"',
                    `value: ${value}`,
                );
                const modifiedUrl = invalidParams.replace("?id=5", "?id=7");

                expect(save(lastSaved, invalidParams)).toEqual(invalidParams);
                expect(save(invalidParams, modifiedUrl)).toEqual(modifiedUrl);
            },
        );

        it.each(["value:", 'value: ""'])(
            "updates the URL if the value of a param was removed: %s",
            (emptyValue) => {
                const lastSaved = getYamlHttpRequestFile(
                    "https://example.com?id=5",
                    [queryParam("id", "5")],
                );
                const current = lastSaved.replace('value: "5"', emptyValue);

                expect(save(lastSaved, current)).toEqual(
                    current.replace("?id=5", "?id="),
                );
            },
        );

        it("changes nothing if an enabled query param has no 'value' key", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com?id=5",
                [queryParam("id", "5")],
            );
            const withoutValue = lastSaved.replace(/ *value: "5"\r?\n/, "");
            const modifiedUrl = withoutValue.replace("?id=5", "?id=7");

            expect(withoutValue).not.toEqual(lastSaved);
            expect(save(lastSaved, withoutValue)).toEqual(withoutValue);
            expect(save(withoutValue, modifiedUrl)).toEqual(modifiedUrl);
        });

        it.each([
            ["a path param", pathParam("id", "5")],
            ["a disabled query param", queryParam("id", "5", true)],
        ])(
            "syncs query and path params if %s has a value that is not a string",
            (_, param) => {
                const file = (url: string, params: (typeof param)[]) =>
                    getYamlHttpRequestFile(url, params).replace(
                        'value: "5"',
                        "value: 5",
                    );
                const url = "https://example.com/:id?a=1";
                const lastSaved = file(url, [param, queryParam("a", "1")]);
                const newUrl = "https://example.com/:id/:x?a=1&b=2";

                expect(
                    save(lastSaved, lastSaved.replace(url, newUrl)),
                ).toContain("name: b");
                expect(
                    save(lastSaved, lastSaved.replace(url, newUrl)),
                ).toContain("name: x");
            },
        );

        it("syncs path params if an enabled query param has a value that is not a string", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com?a=5",
                [queryParam("a", "5")],
            ).replace('value: "5"', "value: 5");
            const current = lastSaved.replace("?a=5", "/:x?a=7");
            const saved = save(lastSaved, current);

            expect(saved).toContain("name: x");
            expect(saved).toContain("value: 5");
            expect(saved).toContain("/:x?a=7");
        });

        it("changes nothing if the Yaml syntax is invalid", () => {
            const lastSaved = getYamlHttpRequestFile("https://example.com");
            const current = getYamlHttpRequestFile(
                "https://example.com?a=1",
            ).concat("  broken: [\n");

            expect(save(lastSaved, current)).toEqual(current);
        });

        it("does not read the fragment as part of the last query param if only the URL was modified", () => {
            const lastSaved = getYamlHttpRequestFile("https://example.com");
            const current = getYamlHttpRequestFile(
                "https://example.com?a=1#top",
            );

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com?a=1#top", [
                    queryParam("a", "1"),
                ]),
            );
        });

        it("keeps the fragment and writes the query params before it if only 'params' was modified", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com?a=1#top",
                [queryParam("a", "1")],
            );
            const current = getYamlHttpRequestFile(
                "https://example.com?a=1#top",
                [queryParam("a", "1"), queryParam("b", "2")],
            );

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com?a=1&b=2#top", [
                    queryParam("a", "1"),
                    queryParam("b", "2"),
                ]),
            );
        });

        it("writes the query params before the fragment if the URL had none yet", () => {
            const lastSaved = getYamlHttpRequestFile("https://example.com#top");
            const current = getYamlHttpRequestFile("https://example.com#top", [
                queryParam("a", "1"),
            ]);

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com?a=1#top", [
                    queryParam("a", "1"),
                ]),
            );
        });

        it("keeps the fragment if the query params are removed from the URL", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com?a=1#top",
                [queryParam("a", "1")],
            );
            const current = getYamlHttpRequestFile(
                "https://example.com?a=1#top",
            );

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com#top"),
            );
        });

        it("treats a '?' behind the '#' as part of the fragment", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com#top?a=1",
            );
            const current = getYamlHttpRequestFile(
                "https://example.com#top?a=1",
                [queryParam("b", "2")],
            );

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com?b=2#top?a=1", [
                    queryParam("b", "2"),
                ]),
            );
        });

        it("does not update the URL if the value of an enabled query param contains a '#'", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com?a=b",
                [queryParam("a", "b")],
            );
            const current = getYamlHttpRequestFile("https://example.com?a=b", [
                queryParam("a", "b#c"),
            ]);

            expect(save(lastSaved, current)).toEqual(current);
        });

        it("updates the URL if only a disabled query param contains a '#' in its value", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com?a=1#top",
                [queryParam("a", "1"), queryParam("b", "x#y", true)],
            );
            const current = getYamlHttpRequestFile(
                "https://example.com?a=1#top",
                [
                    queryParam("a", "1"),
                    queryParam("c", "3"),
                    queryParam("b", "x#y", true),
                ],
            );

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com?a=1&c=3#top", [
                    queryParam("a", "1"),
                    queryParam("c", "3"),
                    queryParam("b", "x#y", true),
                ]),
            );
        });
    });

    describe("path params", () => {
        it("adds missing entries if the URL was modified", () => {
            const lastSaved = getYamlHttpRequestFile("https://example.com");
            const current = getYamlHttpRequestFile("https://example.com/:id");

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com/:id", [
                    pathParam("id"),
                ]),
            );
        });

        it("removes entries that are not part of the URL", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com/:id",
                [pathParam("id", "5")],
            );
            const current = getYamlHttpRequestFile("https://example.com", [
                pathParam("id", "5"),
            ]);

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com"),
            );
        });

        it("keeps the values of existing entries", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com/:id",
                [pathParam("id", "5")],
            );
            const current = getYamlHttpRequestFile(
                "https://example.com/:id/:other",
                [pathParam("id", "5")],
            );

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com/:id/:other", [
                    pathParam("id", "5"),
                    pathParam("other"),
                ]),
            );
        });

        it("does not change the URL if only 'params' was modified", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com/:id",
                [pathParam("id", "5")],
            );
            const current = getYamlHttpRequestFile("https://example.com/:id", [
                pathParam("other", "5"),
            ]);

            expect(save(lastSaved, current)).toEqual(current);
        });

        it("applies the changes for query and path params together", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com/:id?a=1",
                [queryParam("a", "1"), pathParam("id")],
            );
            const current = getYamlHttpRequestFile("https://example.com", [
                queryParam("a", "1"),
                pathParam("id"),
            ]);

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com"),
            );
        });

        it("updates the URL for query params and 'params' for path params if both were modified on different sides", () => {
            const lastSaved = getYamlHttpRequestFile(
                "https://example.com?a=1",
                [queryParam("a", "1")],
            );
            const current = getYamlHttpRequestFile(
                "https://example.com/:id?a=1",
                [queryParam("a", "1"), queryParam("b", "2")],
            );

            expect(save(lastSaved, current)).toEqual(
                getYamlHttpRequestFile("https://example.com/:id?a=1&b=2", [
                    queryParam("a", "1"),
                    queryParam("b", "2"),
                    pathParam("id"),
                ]),
            );
        });
    });

    it("changes nothing for request types without 'params'", () => {
        const content = (url: string) =>
            `info:\n  name: request\n  type: graphql\n  seq: 1\n\ngraphql:\n  url: ${url}\n`;

        expect(
            save(
                content("https://example.com"),
                content("https://example.com?a=1"),
            ),
        ).toEqual(content("https://example.com?a=1"));
    });
});

function save(lastSavedContent: string, newContent: string) {
    return applyTextEdits(
        newContent,
        runUpdatesOnWillSave(lastSavedContent, newContent),
    );
}

function toCrlf(content: string) {
    return content.replaceAll("\n", "\r\n");
}
