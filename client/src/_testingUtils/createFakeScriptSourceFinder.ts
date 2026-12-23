import { jest } from "@jest/globals";
import {
    ScriptSource,
    ScriptSourceFinder,
} from "../testRunner/internal/testExecutionUtils/scriptSources";

/** @param source Returned for every script error and test. */
export function createFakeScriptSourceFinder(source?: ScriptSource) {
    return {
        findSourceOfScriptError: jest.fn<
            ScriptSourceFinder["findSourceOfScriptError"]
        >(() => source),
        findSharedSourceOfTest: jest.fn<
            ScriptSourceFinder["findSharedSourceOfTest"]
        >(() => source),
    };
}
