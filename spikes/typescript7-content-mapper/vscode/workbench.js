// Reads the user interface of VS Code over the debugging protocol, since the API cannot tell e.g. whether
// a prompt is shown. Needs VS Code to be started with `--remote-debugging-port`.
"use strict";

async function evaluate(expression) {
    const port = process.env.SPIKE_DEBUGGING_PORT;
    const targets = await (
        await fetch(`http://127.0.0.1:${port}/json/list`)
    ).json();
    const page = targets.find(
        ({ type, url }) => type === "page" && url.includes("workbench"),
    );
    const socket = new WebSocket(page.webSocketDebuggerUrl);

    try {
        await new Promise((resolve, reject) => {
            socket.onopen = resolve;
            socket.onerror = reject;
        });
        const response = new Promise((resolve) => {
            socket.onmessage = ({ data }) => resolve(JSON.parse(data));
        });
        socket.send(
            JSON.stringify({
                id: 1,
                method: "Runtime.evaluate",
                params: { expression, returnByValue: true },
            }),
        );

        return (await response).result.result.value;
    } finally {
        socket.close();
    }
}

/** The texts of the visible elements that match the selector. */
const visibleTexts = (selector) =>
    evaluate(
        `[...document.querySelectorAll(${JSON.stringify(selector)})]
            .filter((e) => e.offsetParent !== null || e.getClientRects().length > 0)
            .map((e) => e.innerText.replace(/\\s+/g, " ").trim())
            .filter(Boolean)`,
    );

/** How often each kind of highlight of occurrences is shown in the editor. */
const shownHighlights = () =>
    evaluate(
        `Object.fromEntries(["wordHighlightText", "wordHighlight", "wordHighlightStrong"].map((name) =>
            [name, document.querySelectorAll(".view-overlays ." + name).length]))`,
    );

/** The placeholder of the input of a shown quick pick, which describes what is asked for. */
const quickPickPlaceholder = () =>
    evaluate(
        `[...document.querySelectorAll(".quick-input-widget input")]
            .filter((e) => e.offsetParent !== null)
            .map((e) => e.placeholder)`,
    );

module.exports = { visibleTexts, shownHighlights, quickPickPlaceholder };
