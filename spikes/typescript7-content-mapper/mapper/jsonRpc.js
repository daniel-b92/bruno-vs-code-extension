// JSON-RPC with `Content-Length` framing, used by the mapper and by the LSP client of the harness.
"use strict";

function createMessageConnection(input, output) {
    let buffer = Buffer.alloc(0);
    let nextId = 1;
    let handleRequest = () => null;
    const pending = new Map();

    input.on("data", (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);

        for (;;) {
            const headerEnd = buffer.indexOf("\r\n\r\n");
            if (headerEnd < 0) {
                return;
            }

            const length = Number(
                /Content-Length: (\d+)/i.exec(
                    buffer.subarray(0, headerEnd).toString("ascii"),
                )[1],
            );
            const bodyStart = headerEnd + 4;
            if (buffer.length < bodyStart + length) {
                return;
            }

            const message = JSON.parse(
                buffer.subarray(bodyStart, bodyStart + length).toString("utf8"),
            );
            buffer = buffer.subarray(bodyStart + length);
            dispatch(message);
        }
    });

    function send(message) {
        const body = Buffer.from(
            JSON.stringify({ jsonrpc: "2.0", ...message }),
            "utf8",
        );
        output.write(`Content-Length: ${body.length}\r\n\r\n`);
        output.write(body);
    }

    function dispatch({ id, method, params, result, error }) {
        if (method === undefined) {
            const request = pending.get(id);
            pending.delete(id);

            if (error) {
                request?.reject(new Error(`${error.code}: ${error.message}`));
            } else {
                request?.resolve(result);
            }
        } else if (id === undefined) {
            handleRequest(method, params);
        } else {
            try {
                send({ id, result: handleRequest(method, params) ?? null });
            } catch (e) {
                send({ id, error: { code: -32603, message: String(e) } });
            }
        }
    }

    return {
        onRequest(handler) {
            handleRequest = handler;
        },
        sendRequest(method, params) {
            const id = nextId++;
            send({ id, method, params });

            return new Promise((resolve, reject) =>
                pending.set(id, { resolve, reject }),
            );
        },
        sendNotification(method, params) {
            send({ method, params });
        },
    };
}

module.exports = { createMessageConnection };
