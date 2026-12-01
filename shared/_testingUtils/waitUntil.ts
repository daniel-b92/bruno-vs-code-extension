/**
 * Polls the condition until it is met. Throws if it is not met within the given time.
 * The description of the condition is added to the error message.
 */
export async function waitUntil(
    condition: () => boolean | PromiseLike<boolean>,
    timeoutInMs = 3000,
    pollIntervalInMs = 20,
    description?: string,
) {
    const start = Date.now();

    while (!(await condition())) {
        if (Date.now() - start > timeoutInMs) {
            const details = description ? ` Expected: ${description}` : "";
            throw new Error(
                `Condition not met within ${timeoutInMs} ms.${details}`,
            );
        }

        await new Promise((resolve) => setTimeout(resolve, pollIntervalInMs));
    }
}
