import { describe, it, expect, jest, afterEach } from "@jest/globals";
import { LineBreakType, RequestType } from "@global_shared";
import { mockVsCodeSettings } from "../../_testingUtils";
import { getContentForMetaBlock } from "./getContentForMetaBlock";

const content = { name: "my request", type: RequestType.Http, sequence: 3 };

describe("getContentForMetaBlock", () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("writes name, type and sequence", () => {
        expect(
            getContentForMetaBlock(
                "/collection/a.bru",
                content,
                LineBreakType.Lf,
            ),
        ).toBe("meta {\n  name: my request\n  type: http\n  seq: 3\n}\n");
    });

    it("uses the line break from the settings if none is given", () => {
        mockVsCodeSettings({ "files.eol": LineBreakType.Crlf });

        expect(getContentForMetaBlock("/collection/a.bru", content)).toBe(
            "meta {\r\n  name: my request\r\n  type: http\r\n  seq: 3\r\n}\r\n",
        );
    });
});
