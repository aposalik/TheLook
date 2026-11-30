import assert from "node:assert/strict";
import test from "node:test";
import { workspaceModeFromPath, workspacePath } from "./workspace";

test("direct Studio URLs initialize Studio mode", () => {
  assert.equal(workspaceModeFromPath("/studio"), "studio");
  assert.equal(workspaceModeFromPath("/studio/"), "studio");
  assert.equal(workspaceModeFromPath("/"), "fitting");
  assert.equal(workspaceModeFromPath("/tryon"), "fitting");
});

test("workspace modes map to client-side history URLs", () => {
  assert.equal(workspacePath("fitting"), "/");
  assert.equal(workspacePath("studio"), "/studio");
});
