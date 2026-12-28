import assert from "node:assert/strict";
import test from "node:test";
import { avatarPath, garmentPath, isSafeStoragePath } from "./storage-path";

test("accepts the object paths the app creates", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  for (const path of [garmentPath(id, id), avatarPath(id, id), `${id}/${id}-${id}.webp`]) assert.equal(isSafeStoragePath(path), true);
});

test("rejects paths that could address another object or storage route", () => {
  for (const path of ["", "file.webp", "a/../b/c.jpg", "a/./b", "a//b", "/a/b", "a/b/", "a/%2e%2e/b", "a\\..\\b", "a/b?x=1", "a/b#c", "a/b\n"]) {
    assert.equal(isSafeStoragePath(path), false, path);
  }
});

test("an id from the browser cannot lead out of the owner's folder", () => {
  for (const id of ["", "..", "../other/garment"]) {
    assert.equal(isSafeStoragePath(garmentPath("owner", id)), false, id);
    assert.equal(isSafeStoragePath(avatarPath("owner", id)), false, id);
  }
});
