import { describe, it, expect } from "@jest/globals";
import { CollectionFormat } from "../../baseModel/interfaces";
import { isCollectionRootFileContent } from "./isCollectionRootFileContent";

describe("isCollectionRootFileContent", () => {
    it.each([
        [`{"version": "1", "name": "a", "type": "collection"}`, true],
        [`{"type": "collection"}`, true],
        [`{"type": "workspace"}`, false],
        ["{}", false],
        ["[]", false],
        ["null", false],
        ["", false],
        [`{"type": "collection"`, false],
    ])("checks bruno.json with the content %j", (content, expected) => {
        expect(isCollectionRootFileContent(content, CollectionFormat.Bru)).toBe(
            expected,
        );
    });

    it.each([
        ["opencollection: 1.0.0\ninfo:\n  name: a\n", true],
        ["info:\n  name: a\nopencollection: 1.0.0\n", true],
        ["opencollection:\n", true],
        [`"opencollection": 1.0.0\n`, true],
        ["- opencollection: 1.0.0\n", false],
        ["info:\n  name: a\n  type: http\n", false],
        ["info:\n  opencollection: 1.0.0\n", false],
        ["name: env\nvariables: []\n", false],
        ["", false],
    ])("checks opencollection.yml with the content %j", (content, expected) => {
        expect(
            isCollectionRootFileContent(content, CollectionFormat.Yaml),
        ).toBe(expected);
    });
});
