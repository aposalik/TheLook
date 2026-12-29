import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { loadDrawable } from "./drawable";

const MESSAGE = "A picture could not be loaded. Check your connection and try again.";

/** Stands in for the browser's `Image` and records what it is asked to load. */
function fakeImage(t: TestContext, outcome: "load" | "error" | "nothing") {
  const asked: string[] = [];
  class FakeImage {
    onload = () => {};
    onerror = () => {};
    set src(source: string) {
      asked.push(source);
      if (outcome !== "nothing") queueMicrotask(outcome === "load" ? this.onload : this.onerror);
    }
  }
  Object.assign(globalThis, { Image: FakeImage });
  t.after(() => { Reflect.deleteProperty(globalThis, "Image"); });
  return asked;
}

test("a picture the browser cannot download directly is loaded as an image", async (t) => {
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("Failed to fetch"); });
  const asked = fakeImage(t, "load");
  await loadDrawable("/picture");
  assert.deepEqual(asked, ["/picture"]);
});

test("a picture whose link has ended is an error people can read", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 400 }));
  fakeImage(t, "error");
  await assert.rejects(loadDrawable("/picture"), { message: MESSAGE });
});

test("a download that never ends is given up on, without a second try", async (t) => {
  t.mock.method(AbortSignal, "timeout", () => AbortSignal.abort(new DOMException("timed out", "TimeoutError")));
  t.mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => init.signal!.throwIfAborted());
  const asked = fakeImage(t, "nothing");
  await assert.rejects(loadDrawable("/picture"), { message: MESSAGE });
  assert.deepEqual(asked, []);
});

test("the second try ends with the same limit", async (t) => {
  const limit = new AbortController();
  t.mock.method(AbortSignal, "timeout", () => limit.signal);
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("Failed to fetch"); });
  fakeImage(t, "nothing");
  const loading = loadDrawable("/picture");
  setImmediate(() => limit.abort());
  await assert.rejects(loading, { message: MESSAGE });
});
