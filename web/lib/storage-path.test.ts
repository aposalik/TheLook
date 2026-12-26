import assert from "node:assert/strict";
import test from "node:test";
import { isSafeStoragePath } from "./storage-path";

test("accepts the object paths the app creates", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  for (const path of [`${id}/${id}.png`, `${id}/${id}-${id}.webp`]) assert.equal(isSafeStoragePath(path), true);
});

test("rejects paths that could address another object or storage route", () => {
  for (const path of ["", "file.webp", "a/../b/c.jpg", "a/./b", "a//b", "/a/b", "a/b/", "a/%2e%2e/b", "a\\..\\b", "a/b?x=1", "a/b#c", "a/b\n"]) {
    assert.equal(isSafeStoragePath(path), false, path);
  }
});
