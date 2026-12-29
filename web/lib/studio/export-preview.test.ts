import assert from "node:assert/strict";
import test from "node:test";
import { canvasToBlob } from "./export-preview";

/** A canvas in a browser that can write only these types. Any other type becomes a PNG, as the standard says. */
function canvasThatWrites(...types: string[]) {
  const asked: string[] = [];
  const toBlob = (done: BlobCallback, type = "image/png") => {
    asked.push(type);
    done(new Blob(["picture"], { type: types.includes(type) ? type : "image/png" }));
  };
  return { canvas: { toBlob } as unknown as HTMLCanvasElement, asked };
}

test("an outfit picture is a WebP where the browser can write one", async () => {
  const { canvas, asked } = canvasThatWrites("image/webp", "image/jpeg");
  assert.equal((await canvasToBlob(canvas, false)).type, "image/webp");
  assert.deepEqual(asked, ["image/webp"]);
});

test("in Safari it is a JPEG, because a PNG can be too large to save", async () => {
  const { canvas } = canvasThatWrites("image/jpeg");
  assert.equal((await canvasToBlob(canvas, false)).type, "image/jpeg");
});

test("in Safari a transparent canvas stays a PNG, because a JPEG has no transparency", async () => {
  const { canvas, asked } = canvasThatWrites("image/jpeg");
  assert.equal((await canvasToBlob(canvas, true)).type, "image/png");
  assert.deepEqual(asked, ["image/webp"]);
});

test("a canvas the browser can't write ends with a message", async () => {
  const canvas = { toBlob: (done: BlobCallback) => done(null) } as unknown as HTMLCanvasElement;
  await assert.rejects(canvasToBlob(canvas, false), /could not encode/);
});
