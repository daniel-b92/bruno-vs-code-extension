import { describe, it, expect } from "@jest/globals";
import { TextDocument } from "vscode-languageserver-textdocument";
import { runUpdatesOnWillSave } from "./runUpdatesOnWillSave";

describe("runUpdatesOnWillSave", () => {
    describe("query params", () => {
        it("syncs annotated query parameters in both directions", () => {
            const url = "https://example.com?a=1";
            const updated = "https://example.com?a=2";
            const query = ["@description('first')", "a: 1"];
            const changed = ["@description('first')", "a: 2"];
            const saved = getRequestFile(url, { query });
            const expected = getRequestFile(updated, { query: changed });

            expect(save(saved, getRequestFile(updated, { query }))).toEqual(
                expected,
            );
            expect(
                save(saved, getRequestFile(url, { query: changed })),
            ).toEqual(expected);
            expect(
                save(saved, getRequestFile("https://example.com", { query })),
            ).toEqual(getRequestFile("https://example.com"));
        });

        it("updates the block if only the URL was modified", () => {
            const lastSaved = getRequestFile("https://example.com?a=1", {
                query: ["a: 1"],
            });
            const current = getRequestFile("https://example.com?a=1&b=2", {
                query: ["a: 1"],
            });

            expect(save(lastSaved, current)).toEqual(
                getRequestFile("https://example.com?a=1&b=2", {
                    query: ["a: 1", "b: 2"],
                }),
            );
        });

        it("adds the block if params were pasted into the URL of a request without params", () => {
            const lastSaved = getRequestFile("https://example.com");
            const current = getRequestFile("https://example.com?a=1&b=2");

            expect(save(lastSaved, current)).toEqual(
                getRequestFile("https://example.com?a=1&b=2", {
                    query: ["a: 1", "b: 2"],
                }),
            );
        });

        it("removes the block if all params were removed from the URL", () => {
            const lastSaved = getRequestFile("https://example.com?a=1", {
                query: ["a: 1"],
            });
            const current = getRequestFile("https://example.com", {
                query: ["a: 1"],
            });

            expect(save(lastSaved, current)).toEqual(
                getRequestFile("https://example.com"),
            );
        });

        it("updates the URL if only the block was modified", () => {
            const lastSaved = getRequestFile("https://example.com?a=1", {
                query: ["a: 1"],
            });
            const current = getRequestFile("https://example.com?a=1", {
                query: ["a: 1", "b: 2"],
            });

            expect(save(lastSaved, current)).toEqual(
                getRequestFile("https://example.com?a=1&b=2", {
                    query: ["a: 1", "b: 2"],
                }),
            );
        });

        it("removes the query params from the URL if the block was removed", () => {
            const lastSaved = getRequestFile("https://example.com?a=1", {
                query: ["a: 1"],
            });
            const current = getRequestFile("https://example.com?a=1");

            expect(save(lastSaved, current)).toEqual(
                getRequestFile("https://example.com"),
            );
        });

        it("changes nothing if both the URL and the block were modified", () => {
            const lastSaved = getRequestFile("https://example.com?a=1", {
                query: ["a: 1"],
            });
            const current = getRequestFile("https://example.com?a=1&b=2", {
                query: ["a: 1", "c: 3"],
            });

            expect(save(lastSaved, current)).toEqual(current);
        });

        it("changes nothing if neither the URL params nor the block were modified", () => {
            const lastSaved = getRequestFile("https://example.com?a=1", {
                query: ["a: 1"],
            });
            const current = getRequestFile("https://other.com?a=1", {
                query: ["a: 1"],
            });

            expect(save(lastSaved, current)).toEqual(current);
        });

        it("does not touch an inconsistency that already existed on the last save", () => {
            const lastSaved = getRequestFile("https://example.com?a=1", {
                query: ["b: 2"],
            });

            expect(save(lastSaved, lastSaved)).toEqual(lastSaved);
        });

        it("ignores changes of disabled entries in the block", () => {
            const lastSaved = getRequestFile("https://example.com?a=1", {
                query: ["a: 1"],
            });
            const current = getRequestFile("https://example.com?a=1&b=2", {
                query: ["a: 1", "~c: 3"],
            });

            expect(save(lastSaved, current)).toEqual(
                getRequestFile("https://example.com?a=1&b=2", {
                    query: ["a: 1", "b: 2", "~c: 3"],
                }),
            );
        });

        it("updates the URL without quotes if a quoted query param name was in the modified block", () => {
            const lastSaved = getRequestFile(
                "https://example.com?filter:name=x",
                { query: ['"filter:name": x'] },
            );
            const current = getRequestFile(
                "https://example.com?filter:name=x",
                { query: ['"filter:name": x', "b: 2"] },
            );

            expect(save(lastSaved, current)).toEqual(
                getRequestFile("https://example.com?filter:name=x&b=2", {
                    query: ['"filter:name": x', "b: 2"],
                }),
            );
        });

        it("does not read the fragment as part of the last query param if only the URL was modified", () => {
            const lastSaved = getRequestFile("https://example.com");
            const current = getRequestFile("https://example.com?a=1#top");

            expect(save(lastSaved, current)).toEqual(
                getRequestFile("https://example.com?a=1#top", {
                    query: ["a: 1"],
                }),
            );
        });

        it("writes quoted names in the block if the URL was modified", () => {
            const lastSaved = getRequestFile(
                "https://example.com?filter:name=x",
                { query: ['"filter:name": x', '~"a b": 3'] },
            );
            const current = getRequestFile(
                "https://example.com?filter:name=x&{{name}}=1&a b=2",
                { query: ['"filter:name": x', '~"a b": 3'] },
            );

            expect(save(lastSaved, current)).toEqual(
                getRequestFile(
                    "https://example.com?filter:name=x&{{name}}=1&a b=2",
                    {
                        query: [
                            '"filter:name": x',
                            '"{{name}}": 1',
                            '"a b": 2',
                            '~"a b": 3',
                        ],
                    },
                ),
            );
        });

        it("changes nothing if a quoted query param name already matches the URL", () => {
            const content = getRequestFile(
                "https://example.com?filter:name=x",
                { query: ['"filter:name": x'] },
            );

            expect(save(content, content)).toEqual(content);
        });
        it("keeps the fragment and writes the query params before it if only the block was modified", () => {
            const lastSaved = getRequestFile("https://example.com?a=1#top", {
                query: ["a: 1"],
            });
            const current = getRequestFile("https://example.com?a=1#top", {
                query: ["a: 1", "b: 2"],
            });

            expect(save(lastSaved, current)).toEqual(
                getRequestFile("https://example.com?a=1&b=2#top", {
                    query: ["a: 1", "b: 2"],
                }),
            );
        });

        it("writes the query params before the fragment if the URL had none yet", () => {
            const lastSaved = getRequestFile("https://example.com#top");
            const current = getRequestFile("https://example.com#top", {
                query: ["a: 1"],
            });

            expect(save(lastSaved, current)).toEqual(
                getRequestFile("https://example.com?a=1#top", {
                    query: ["a: 1"],
                }),
            );
        });

        it("keeps the fragment if the query params are removed from the URL", () => {
            const lastSaved = getRequestFile("https://example.com?a=1#top", {
                query: ["a: 1"],
            });
            const current = getRequestFile("https://example.com?a=1#top");

            expect(save(lastSaved, current)).toEqual(
                getRequestFile("https://example.com#top"),
            );
        });

        it("treats a '?' behind the '#' as part of the fragment", () => {
            const lastSaved = getRequestFile("https://example.com#top?a=1");
            const current = getRequestFile("https://example.com#top?a=1", {
                query: ["b: 2"],
            });

            expect(save(lastSaved, current)).toEqual(
                getRequestFile("https://example.com?b=2#top?a=1", {
                    query: ["b: 2"],
                }),
            );
        });

        it("does not update the URL if the value of an enabled entry contains a '#'", () => {
            const lastSaved = getRequestFile("https://example.com?a=b", {
                query: ["a: b"],
            });
            const current = getRequestFile("https://example.com?a=b", {
                query: ["a: b#c"],
            });

            expect(save(lastSaved, current)).toEqual(current);
        });

        it("updates the URL if only a disabled entry contains a '#' in its value", () => {
            const lastSaved = getRequestFile("https://example.com?a=1#top", {
                query: ["a: 1", "~b: x#y"],
            });
            const current = getRequestFile("https://example.com?a=1#top", {
                query: ["a: 1", "c: 3", "~b: x#y"],
            });

            expect(save(lastSaved, current)).toEqual(
                getRequestFile("https://example.com?a=1&c=3#top", {
                    query: ["a: 1", "c: 3", "~b: x#y"],
                }),
            );
        });
    });

    describe("path params", () => {
        it("removes only the annotations of obsolete path keys", () => {
            const kept = ["@description('keep')", "id: 5"];
            const path = ["@description('remove')", "name: xyz", ...kept];
            const url = "https://example.com/:id";
            expect(
                save(
                    getRequestFile("https://example.com/:name/:id", { path }),
                    getRequestFile(url, { path }),
                ),
            ).toEqual(getRequestFile(url, { path: kept }));
        });

        it("adds missing keys to the block if the URL was modified", () => {
            const lastSaved = getRequestFile("https://example.com/:id", {
                path: ["id: 5"],
            });
            const current = getRequestFile("https://example.com/:id/:name", {
                path: ["id: 5"],
            });

            expect(save(lastSaved, current)).toEqual(
                getRequestFile("https://example.com/:id/:name", {
                    path: ["id: 5", "name: "],
                }),
            );
        });

        it("does not change the URL if only the block was modified", () => {
            const lastSaved = getRequestFile("https://example.com/:id", {
                path: ["id: 5"],
            });
            const current = getRequestFile("https://example.com/:id", {
                path: ["other: 5"],
            });

            expect(save(lastSaved, current)).toEqual(current);
        });
    });

    it("changes nothing for request types that do not support URL params", () => {
        const lastSaved = getRequestFile("grpc://example.com", {}, "grpc");
        const current = getRequestFile("grpc://example.com?a=1", {}, "grpc");

        expect(save(lastSaved, current)).toEqual(current);
    });

    it("changes nothing if the query params block is invalid", () => {
        const lastSaved = getRequestFile("https://example.com", {
            query: ["a: 1", "b"],
        });
        const current = getRequestFile("https://example.com?a=1", {
            query: ["a: 1", "b"],
        });

        expect(save(lastSaved, current)).toEqual(current);
    });
});

function save(lastSavedContent: string, newContent: string) {
    return TextDocument.applyEdits(
        TextDocument.create("file:///request.bru", "bru", 1, newContent),
        runUpdatesOnWillSave(lastSavedContent, newContent),
    );
}

function getRequestFile(
    url: string,
    blocks: { query?: string[]; path?: string[] } = {},
    type = "http",
) {
    const dictionaryBlock = (name: string, lines?: string[]) =>
        lines ? [`${name} {\n${lines.map((l) => `  ${l}\n`).join("")}}`] : [];

    return [
        `meta {\n  name: request\n  type: ${type}\n  seq: 1\n}`,
        `get {\n  url: ${url}\n  body: none\n  auth: none\n}`,
        ...dictionaryBlock("params:query", blocks.query),
        ...dictionaryBlock("params:path", blocks.path),
    ]
        .join("\n\n")
        .concat("\n");
}
