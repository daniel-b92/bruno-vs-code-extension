import { describe, it, expect } from "@jest/globals";
import { Position, TextDocumentHelper } from "../../..";
import {
    getCodeBlockBoundsFromBruFile,
    isGrpcRequestInBruFile,
} from "./getCodeBlockBoundsFromBruFile";

describe("getCodeBlockBoundsFromBruFile", () => {
    it("returns the brackets of all code blocks in the order of the file", () => {
        const bounds = getBounds(`meta {
  name: a
}

get {
  url: http://x
}

script:post-response {
  bru.setVar("a", 1);
}

tests {
  test("x", () => {});
}
`);

        expect(bounds).toEqual([
            {
                name: "script:post-response",
                openingBracket: new Position(8, 21),
                closingBracket: new Position(10, 0),
            },
            {
                name: "tests",
                openingBracket: new Position(12, 6),
                closingBracket: new Position(14, 0),
            },
        ]);
    });

    it("returns blocks with trailing whitespace after the opening bracket and with CRLF line breaks", () => {
        const bounds = getBounds(
            "script:pre-request {  \r\n  const a = 1;\r\n}\r\n",
        );

        expect(bounds).toEqual([
            {
                name: "script:pre-request",
                openingBracket: new Position(0, 19),
                closingBracket: new Position(2, 0),
            },
        ]);
    });

    it("returns the gRPC-specific code blocks", () => {
        const bounds = getBounds(`script:grpc:before-call-start {
  bru.grpc.x();
}
script:grpc:after-call-end {
}
`);

        expect(bounds.map(({ name }) => name)).toEqual([
            "script:grpc:before-call-start",
            "script:grpc:after-call-end",
        ]);
    });

    it("lets a code block without closing bracket extend to the end of the file", () => {
        const bounds = getBounds(`meta {
  name: a
}

tests {
  const a = 1;
`);

        expect(bounds).toEqual([
            {
                name: "tests",
                openingBracket: new Position(4, 6),
                closingBracket: undefined,
            },
        ]);
    });

    it("does not find blocks within the content of other blocks", () => {
        const bounds = getBounds(`body:json {
  {
    "a": 1
  }
tests {
}
tests {
  const a = 1;
}
`);

        expect(bounds).toEqual([
            {
                name: "tests",
                openingBracket: new Position(6, 6),
                closingBracket: new Position(8, 0),
            },
        ]);
    });

    it("returns all blocks with the same name", () => {
        const bounds = getBounds(`tests {
  const a = 1;
}
tests {
  const b = 2;
}
`);

        expect(bounds.map(({ openingBracket }) => openingBracket.line)).toEqual(
            [0, 3],
        );
    });

    it("ends a code block at the first line that only consists of the closing bracket", () => {
        const bounds = getBounds(`tests {
  const a = \`
}
\`;
}
`);

        expect(bounds[0].closingBracket).toEqual(new Position(2, 0));
    });

    it("does not treat indented closing brackets as the end of the block", () => {
        const bounds = getBounds(`tests {
  function a() {
  }
}
`);

        expect(bounds[0].closingBracket).toEqual(new Position(3, 0));
    });

    it("returns nothing for files without code blocks", () => {
        expect(getBounds("meta {\n  name: a\n}\n")).toEqual([]);
        expect(getBounds("")).toEqual([]);
    });
});

describe("isGrpcRequestInBruFile", () => {
    it("is true for files with the request type 'grpc'", () => {
        expect(
            isGrpc(`meta {
  name: a
  type: grpc
}
`),
        ).toBe(true);
    });

    it("is true for files with a gRPC-specific code block, even if the meta block has no type", () => {
        expect(
            isGrpc(`meta {
  name: a
}

script:grpc:before-message-send {
}
`),
        ).toBe(true);
    });

    it("is false for other requests", () => {
        expect(
            isGrpc(`meta {
  name: a
  type: http
}

script:pre-request {
}
`),
        ).toBe(false);
        expect(isGrpc("tests {\n}\n")).toBe(false);
    });

    it("is false if the type is disabled", () => {
        expect(isGrpc("meta {\n  ~type: grpc\n}\n")).toBe(false);
    });
});

function getBounds(content: string) {
    return getCodeBlockBoundsFromBruFile(new TextDocumentHelper(content));
}

function isGrpc(content: string) {
    return isGrpcRequestInBruFile(new TextDocumentHelper(content));
}
