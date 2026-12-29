import assert from "node:assert/strict";
import test from "node:test";
import { pictureFileName } from "./download-picture";

test("an exported picture is named after what the browser really wrote, with the day on the user's clock", () => {
  // Just after midnight on the user's clock, whatever time zone the test runs in.
  const now = new Date(2026, 11, 29, 0, 30);
  assert.equal(pictureFileName("thelook-fitting", "image/webp", now), "thelook-fitting-2026-12-29.webp");
  assert.equal(pictureFileName("thelook-fitting", "image/png", now), "thelook-fitting-2026-12-29.png");
  assert.equal(pictureFileName("thelook-outfit", "image/jpeg", now), "thelook-outfit-2026-12-29.jpg");
});
