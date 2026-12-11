import { isArrayBlockField } from "../../../genericFields/typeguards/isArrayBlockField";
import { Block, ArrayBlock } from "../../../../..";

export function isBlockArrayBlock(block: Block): block is ArrayBlock {
    return (
        Array.isArray(block.content) &&
        block.content.every((content) => isArrayBlockField(content))
    );
}
