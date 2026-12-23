import { describe, it, expect } from "@jest/globals";
import { CollectionFormat } from "../../..";
import { getRequestInfoLineIndex } from "./getRequestInfoLineIndex";

const bruContent = `meta {
  name: request
  seq: 1
}

get {
  url: https://example.com
}
`;

const yamlContent = `info:
  name: request
  seq: 1

http:
  method: GET
`;

describe("getRequestInfoLineIndex", () => {
    it.each([
        [CollectionFormat.Bru, bruContent],
        [CollectionFormat.Yaml, yamlContent],
    ])("returns the first line of a %s request file", (format, content) => {
        expect(getRequestInfoLineIndex(content, format)).toBe(0);
    });

    it.each([
        [CollectionFormat.Bru, bruContent],
        [CollectionFormat.Yaml, yamlContent],
    ])(
        "returns the line of a %s request file after inserting lines above",
        (format, content) => {
            expect(getRequestInfoLineIndex(`\n\n${content}`, format)).toBe(2);
            expect(
                getRequestInfoLineIndex(
                    `\n\n${content}`.replace(/\n/g, "\r\n"),
                    format,
                ),
            ).toBe(2);
        },
    );

    it("finds the meta block of a Bru file, if it is not the first block", () => {
        const content = `get {
  url: https://example.com
}

meta {
  seq: 1
}
`;

        expect(getRequestInfoLineIndex(content, CollectionFormat.Bru)).toBe(4);
    });

    it("ignores a nested info key in a Yaml file", () => {
        const content = `http:
  body:
    data: |-
      info: text
info:
  seq: 1
`;

        expect(getRequestInfoLineIndex(content, CollectionFormat.Yaml)).toBe(4);
    });

    it.each([
        [CollectionFormat.Bru, "get {\n  url: meta\n}\n"],
        [CollectionFormat.Yaml, "http:\n  info: text\n"],
        [CollectionFormat.Bru, yamlContent],
        [CollectionFormat.Yaml, bruContent],
    ])(
        "returns nothing, if a %s file does not have the section",
        (format, content) => {
            expect(getRequestInfoLineIndex(content, format)).toBeUndefined();
        },
    );
});
