import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { askGeminiJson } from "./gemini";

process.env.THELOOK_GEMINI_API_KEY = "test-key";

const answer = (value: unknown) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] }));

/** Settles only when the caller gives up, like a connection that went quiet. */
const silence = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));

/** Answers per model and returns the models that were asked. Time limits run out after 5 ms. */
function mockGemini(t: TestContext, reply: (model: string, signal: AbortSignal) => Response | Promise<Response>) {
  const asked: string[] = [];
  const limits: number[] = [];
  t.mock.method(AbortSignal, "timeout", (ms: number) => {
    limits.push(ms);
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException("timed out", "TimeoutError")), 5);
    return controller.signal;
  });
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const model = /models\/([^:]+):/.exec(url)![1]!;
    asked.push(model);
    return reply(model, init.signal!);
  });
  return { asked, limits };
}

// The client remembers unhealthy models between requests, so these run in order and share that memory.
test("a model that never answers gives way to the next one, and is asked last afterwards", async (t) => {
  let stuck = "";
  const { asked, limits } = mockGemini(t, (model, signal) => {
    stuck ||= model;
    return model === stuck ? silence(signal) : answer({ from: model });
  });

  const first = await askGeminiJson<{ from: string }>({ prompt: "hi" });
  assert.equal(asked.length, 2);
  assert.equal(first.from, asked[1]);
  assert.ok(limits.every((ms) => ms > 0 && ms <= 15_000));

  await askGeminiJson({ prompt: "again" });
  assert.equal(asked.length, 3);
  assert.equal(asked[2], asked[1]);
});

test("an answer that stops halfway counts as stuck too", async (t) => {
  let cut = "";
  const { asked } = mockGemini(t, (model, signal) => {
    cut ||= model;
    if (model !== cut) return answer({ from: model });
    return new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"candidates":'));
        signal.addEventListener("abort", () => controller.error(signal.reason));
      },
    }));
  });

  const reply = await askGeminiJson<{ from: string }>({ prompt: "hi" });
  assert.equal(asked.length, 2);
  assert.equal(reply.from, asked[1]);
});

test("a dropped connection is tried again with the next model", async (t) => {
  const { asked } = mockGemini(t, (model) => {
    if (asked.length === 1) throw new TypeError("fetch failed");
    return answer({ from: model });
  });

  const reply = await askGeminiJson<{ from: string }>({ prompt: "hi" });
  assert.equal(asked.length, 2);
  assert.equal(reply.from, asked[1]);
});

test("when nothing answers it stops after 30 seconds in total and says why", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const { asked, limits } = mockGemini(t, (_, signal) => {
    // Each attempt uses up its whole limit.
    t.mock.timers.setTime(Date.now() + limits.at(-1)!);
    return silence(signal);
  });

  await assert.rejects(askGeminiJson({ prompt: "hi" }), /timed out/);
  assert.equal(asked.length, 2);
  assert.equal(limits.reduce((sum, ms) => sum + ms, 0), 30_000);
});
