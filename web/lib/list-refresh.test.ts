import assert from "node:assert/strict";
import test from "node:test";

import { linksEndSoon, loadPage, mergeRefresh, reloadPages } from "./list-refresh";

const MINUTE = 60 * 1000;

type Entry = { id: string; image: string; slots?: string[]; isCutout?: boolean };

const link = (id: string, version = 1): Entry => ({ id, image: `https://files/${id}?v=${version}` });
const uploading = (id: string): Entry => ({ id, image: "data:image/png;base64,AA" });
const isSaved = (entry: Entry) => !entry.image.startsWith("data:image/");
const merge = (before: Entry[], now: Entry[], received: Entry[]) => {
  const { waiting, stored } = mergeRefresh(before, now, received, isSaved);
  return [...waiting, ...stored];
};

test("links are renewed ten minutes before they end", () => {
  const now = 1_000 * MINUTE;
  assert.equal(linksEndSoon(3, now - 49 * MINUTE, now), false);
  assert.equal(linksEndSoon(3, now - 50 * MINUTE, now), true);
  assert.equal(linksEndSoon(3, 0, now), true);
  assert.equal(linksEndSoon(0, 0, now), false);
});

test("a refresh gives every entry its new link", () => {
  assert.deepEqual(merge([link("a"), link("b")], [link("a"), link("b")], [link("a", 2), link("b", 2)]),
    [link("a", 2), link("b", 2)]);
});

test("a garment that is still uploading stays in the list", () => {
  assert.deepEqual(merge([uploading("new"), link("a")], [uploading("new"), link("a")], [link("a", 2)]),
    [uploading("new"), link("a", 2)]);
});

test("an upload that finished meanwhile stays in the list", () => {
  assert.deepEqual(merge([uploading("new"), link("a")], [link("new"), link("a")], [link("a", 2)]),
    [link("new"), link("a", 2)]);
});

test("a garment added meanwhile stays in the list", () => {
  assert.deepEqual(merge([link("a")], [uploading("new"), link("a")], [link("a", 2)]),
    [uploading("new"), link("a", 2)]);
});

test("a garment removed meanwhile does not come back", () => {
  assert.deepEqual(merge([link("a"), link("b")], [link("a")], [link("a", 2), link("b", 2)]), [link("a", 2)]);
});

test("a garment removed on another device is gone", () => {
  assert.deepEqual(merge([link("a"), link("b")], [link("a"), link("b")], [link("a", 2)]), [link("a", 2)]);
});

test("a garment added on another device appears where the server puts it", () => {
  assert.deepEqual(merge([link("a")], [link("a")], [link("other"), link("a", 2)]), [link("other"), link("a", 2)]);
});

test("roles changed meanwhile are kept, with the new link", () => {
  const before = { ...link("a"), slots: ["top"] };
  const received = { ...link("a", 2), slots: ["top"] };
  assert.deepEqual(merge([before], [{ ...before, slots: ["outerwear"] }], [received]),
    [{ ...link("a", 2), slots: ["outerwear"] }]);
});

test("what only this device knows is kept", () => {
  const photo = { ...link("a"), isCutout: true };
  assert.deepEqual(merge([photo], [photo], [link("a", 2)]), [{ ...link("a", 2), isCutout: true }]);
});

test("an entry that moved to the next page between two requests is listed once", () => {
  assert.deepEqual(merge([], [], [link("a"), link("b"), link("b"), link("c")]), [link("a"), link("b"), link("c")]);
});

test("a list is reloaded as far as it was loaded", async (t) => {
  const asked: string[] = [];
  t.mock.method(globalThis, "fetch", async (path: string) => {
    asked.push(path);
    return Response.json(path);
  });
  const reload = async (count: number) => {
    asked.length = 0;
    assert.deepEqual(await reloadPages("/feed", count, 36, 72), asked);
    return asked.map((path) => path.replace("/feed?", ""));
  };
  assert.deepEqual(await reload(0), ["offset=0&limit=36"]);
  assert.deepEqual(await reload(36), ["offset=0&limit=36"]);
  assert.deepEqual(await reload(50), ["offset=0&limit=50"]);
  assert.deepEqual(await reload(72), ["offset=0&limit=72"]);
  assert.deepEqual(await reload(150), ["offset=0&limit=72", "offset=72&limit=72", "offset=144&limit=72"]);
});

test("a page that never arrives is given up on", async (t) => {
  t.mock.method(AbortSignal, "timeout", () => AbortSignal.abort(new DOMException("timed out", "TimeoutError")));
  t.mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => {
    init.signal!.throwIfAborted();
  });
  await assert.rejects(loadPage("/feed", 0, 36), { name: "TimeoutError" });
});

test("a refused page is an error", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ error: "Not authenticated." }, { status: 401 }));
  await assert.rejects(loadPage("/feed", 0, 36), { message: "Not authenticated." });
  t.mock.method(globalThis, "fetch", async () => new Response("<h1>504</h1>", { status: 504 }));
  await assert.rejects(loadPage("/feed", 0, 36), { message: "The list failed to load (504)." });
});
