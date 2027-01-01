import { describe, expect, it } from "@jest/globals";
import {
    AssertionOperator,
    BrunoRequestFile,
    CollectionFormat,
    getCommonAssertionExpressions,
    getUnaryAssertionOperators,
} from "@global_shared";
import { applyCompletionItem } from "@global_shared/_testingUtils";
import {
    CURSOR,
    requestCompletions,
    toTestFile,
} from "../../../../shared/_testingUtils/languageRequestTestUtils";

describe("completions in assert blocks", () => {
    describe("expressions", () => {
        it("offers the common expressions in an empty line", async () => {
            const result = await requestAssertCompletions(`  ${CURSOR}`);

            expect(labelsOf(result)).toEqual(getCommonAssertionExpressions());
        });

        it("offers expressions that are already used in other lines, because they can be asserted multiple times", async () => {
            const result = await requestAssertCompletions(
                `  res.status: eq 200\n  ${CURSOR}`,
            );

            expect(labelsOf(result)).toEqual(getCommonAssertionExpressions());
        });

        it("does not mark the expressions as optional", async () => {
            const result = await requestAssertCompletions(`  ${CURSOR}`);

            expect(
                result?.every(({ labelDetails }) => labelDetails == undefined),
            ).toBe(true);
        });

        it("replaces the typed text with the selected expression", async () => {
            const content = getContent(`  res.st${CURSOR}: eq 200`);
            const result = await requestCompletions(
                CollectionFormat.Bru,
                toTestFile({ item: requestFile, content }),
            );

            const updated = applyCompletionItem(
                content.replace(CURSOR, ""),
                result?.find(({ label }) => label == "res.status") as never,
            );

            expect(updated).toContain("  res.status: eq 200");
        });
    });

    describe("operators", () => {
        it("offers all operators after the colon", async () => {
            const result = await requestAssertCompletions(
                `  res.status: ${CURSOR}`,
            );

            expect(labelsOf(result)).toEqual(Object.values(AssertionOperator));
        });

        it("offers the operators if no space was typed after the colon yet", async () => {
            const result = await requestAssertCompletions(
                `  res.status:${CURSOR}`,
            );

            expect(labelsOf(result)).toEqual(Object.values(AssertionOperator));
        });

        it("marks the operators that don't need a value", async () => {
            const result = await requestAssertCompletions(
                `  res.status: ${CURSOR}`,
            );

            const withoutValue = result
                ?.filter(({ detail }) => detail == "no value needed")
                .map(({ label }) => label);
            expect(withoutValue).toEqual(getUnaryAssertionOperators());
        });

        it("inserts the operator after the colon", async () => {
            const updated = await selectOperator(
                `  res.status:${CURSOR}`,
                AssertionOperator.Equals,
            );

            expect(updated).toContain("  res.status: eq\n");
        });

        it("replaces the partly typed operator", async () => {
            const updated = await selectOperator(
                `  res.status: no${CURSOR}`,
                AssertionOperator.NotEquals,
            );

            expect(updated).toContain("  res.status: neq\n");
        });

        it("only replaces the first word, so that the operand is kept", async () => {
            const updated = await selectOperator(
                `  res.status: e${CURSOR}q 200`,
                AssertionOperator.GreaterThan,
            );

            expect(updated).toContain("  res.status: gt 200\n");
        });

        it("keeps the operand if the cursor is before the operator", async () => {
            const updated = await selectOperator(
                `  res.status: ${CURSOR}eq 200`,
                AssertionOperator.LessThan,
            );

            expect(updated).toContain("  res.status: lt 200\n");
        });

        it("keeps a value without operator, if the cursor is before it", async () => {
            const updated = await selectOperator(
                `  res.status: ${CURSOR}200`,
                AssertionOperator.Equals,
            );

            expect(updated).toContain("  res.status: eq 200\n");
        });

        it("keeps a variable reference without operator, if the cursor is before it", async () => {
            const updated = await selectOperator(
                `  res.status:${CURSOR}{{expected}}`,
                AssertionOperator.GreaterThan,
            );

            expect(updated).toContain("  res.status: gt {{expected}}\n");
        });

        it("keeps all spaces within the operand", async () => {
            const updated = await selectOperator(
                `  res.body: contains${CURSOR} some  text`,
                AssertionOperator.StartsWith,
            );

            expect(updated).toContain("  res.body: startsWith some  text\n");
        });

        it.each([
            `  res.body: '''${CURSOR}\n    eq name: abc\n  '''`,
            `  res.body: '''\n    eq name: abc${CURSOR}\n  '''`,
        ])(
            "does not offer operators in a multiline value: %s",
            async (content) => {
                const result = await requestAssertCompletions(content);

                expect(labelsOf(result)).toEqual([]);
            },
        );

        it("offers operators on the next assertion after a multiline value", async () => {
            const result = await requestAssertCompletions(
                `  res.body: '''\n    eq name: abc\n  '''\n  res.status: ${CURSOR}`,
            );

            expect(labelsOf(result)).toEqual(Object.values(AssertionOperator));
        });

        it("does not offer operators after the first word", async () => {
            const result = await requestAssertCompletions(
                `  res.status: eq ${CURSOR}`,
            );

            expect(labelsOf(result)).toEqual([]);
        });

        it("does not offer operators within a variable reference", async () => {
            const result = await requestAssertCompletions(
                `  res.status: {{status${CURSOR}`,
            );

            expect(labelsOf(result)).toEqual([]);
        });

        it("does not offer operators for disabled assertions", async () => {
            const result = await requestAssertCompletions(
                `  ~res.status: ${CURSOR}`,
            );

            expect(labelsOf(result)).toEqual([]);
        });

        it("does not offer operators in other dictionary blocks", async () => {
            const result = await requestCompletions(
                CollectionFormat.Bru,
                toTestFile({
                    item: requestFile,
                    content: `${getContent("")}\nheaders {\n  Accept: ${CURSOR}\n}\n`,
                }),
            );

            expect(labelsOf(result)).toEqual([]);
        });
    });
});

const requestFile = new BrunoRequestFile("/collection/request.bru", 1);

function getContent(assertBlockContent: string) {
    return `meta {
  name: request
  type: http
  seq: 1
}

get {
  url: https://example.com
}

assert {
${assertBlockContent}
}
`;
}

async function requestAssertCompletions(assertBlockContent: string) {
    return await requestCompletions(
        CollectionFormat.Bru,
        toTestFile({
            item: requestFile,
            content: getContent(assertBlockContent),
        }),
    );
}

async function selectOperator(
    assertBlockContent: string,
    operator: AssertionOperator,
) {
    const content = getContent(assertBlockContent);
    const result = await requestCompletions(
        CollectionFormat.Bru,
        toTestFile({ item: requestFile, content }),
    );
    const item = result?.find(({ label }) => label == operator);

    expect(item).toBeDefined();

    return applyCompletionItem(content.replace(CURSOR, ""), item as never);
}

function labelsOf(items: { label: string }[] | undefined) {
    return items?.map(({ label }) => label);
}
