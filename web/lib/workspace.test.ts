import assert from "node:assert/strict";
import test from "node:test";
import { workspaceModeFromPath, workspacePath, workspaceToolFromParam } from "./workspace";

test("direct Studio URLs initialize Studio mode", () => {
  assert.equal(workspaceModeFromPath("/studio"), "studio");
  assert.equal(workspaceModeFromPath("/studio/"), "studio");
  assert.equal(workspaceModeFromPath("/app"), "fitting");
  assert.equal(workspaceModeFromPath("/tryon"), "fitting");
});

test("workspace modes map to client-side history URLs", () => {
  assert.equal(workspacePath("fitting"), "/app");
  assert.equal(workspacePath("studio"), "/studio");
});

test("only known workspace tools open from a URL parameter", () => {
  assert.equal(workspaceToolFromParam("calendar"), "calendar");
  assert.equal(workspaceToolFromParam("admin"), null);
  assert.equal(workspaceToolFromParam(null), null);
});
