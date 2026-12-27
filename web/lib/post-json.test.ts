import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { postJson } from "./post-json";

const NO_ANSWER = /TheLook did not answer\. Check your connection/;

/** Time limits run out after 5 ms. Returns the limits that were asked for. */
function mockServer(t: TestContext, reply: (signal: AbortSignal) => Response | Promise<Response>) {
  const limits: number[] = [];
  t.mock.method(AbortSignal, "timeout", (ms: number) => {
    limits.push(ms);
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException("timed out", "TimeoutError")), 5);
    return controller.signal;
  });
  t.mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => reply(init.signal!));
  return limits;
}

test("returns the answer", async (t) => {
  mockServer(t, () => Response.json({ looks: [1] }));
  assert.deepEqual(await postJson("/api/x", {}, 1000), { looks: [1] });
});

test("a server that never answers is given up on after the limit", async (t) => {
  const limits = mockServer(t, (signal) =>
    new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason))));
  await assert.rejects(postJson("/api/x", {}, 30_000), NO_ANSWER);
  assert.deepEqual(limits, [30_000]);
});

test("the limit also covers an answer that stops halfway", async (t) => {
  mockServer(t, (signal) => new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"looks":'));
      signal.addEventListener("abort", () => controller.error(signal.reason));
    },
  })));
  await assert.rejects(postJson("/api/x", {}, 1000), NO_ANSWER);
});

test("a lost connection reads the same as no answer", async (t) => {
  mockServer(t, () => { throw new TypeError("Load failed"); });
  await assert.rejects(postJson("/api/x", {}, 1000), NO_ANSWER);
});

test("the server's own message is passed on", async (t) => {
  mockServer(t, () => Response.json({ error: "Too many requests. Please try again later." }, { status: 429 }));
  await assert.rejects(postJson("/api/x", {}, 1000), { message: "Too many requests. Please try again later." });
});

test("an error page from the host is not shown to the person", async (t) => {
  mockServer(t, () => new Response("<h1>504</h1>", { status: 504 }));
  await assert.rejects(postJson("/api/x", {}, 1000), { message: "Something went wrong. Please try again." });
});
