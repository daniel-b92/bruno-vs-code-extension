import { jest } from "@jest/globals";
import { InputBoxOptions, window } from "vscode";

/**
 * Makes the input box return the entered value. Like in VS Code, it cannot be confirmed if the value is rejected by the validation,
 * so `undefined` is returned then. The results of the validation are collected in `validationMessages`.
 * Tests that use this need to call `jest.restoreAllMocks()` afterwards.
 */
export function mockInputBox(enteredValue: string) {
    const validationMessages: unknown[] = [];
    const showInputBox = jest
        .spyOn(window, "showInputBox")
        .mockImplementation((async (options: InputBoxOptions) => {
            const message = await options.validateInput?.(enteredValue);
            validationMessages.push(message);

            return message ? undefined : enteredValue;
        }) as never);

    return { showInputBox, validationMessages };
}
