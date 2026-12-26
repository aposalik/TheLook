import assert from "node:assert/strict";
import test from "node:test";
import { STUDIO_ASPECT_RATIOS } from "./document";
import { containSize, exportSize, gradientLine, parseLinearGradient } from "./export-geometry";
import { STUDIO_TEMPLATES } from "./templates";

test("an export keeps the shape of the canvas", () => {
  assert.deepEqual(exportSize("4:5"), { width: 1600, height: 2000 });
  assert.deepEqual(exportSize("1:1"), { width: 1600, height: 1600 });
  assert.deepEqual(exportSize("3:4"), { width: 1600, height: 2133 });
  assert.deepEqual(exportSize("9:16"), { width: 1600, height: 2844 });
  for (const ratio of STUDIO_ASPECT_RATIOS) {
    const { width, height } = exportSize(ratio);
    assert.ok(width * height < 20_000_000, `${ratio} exceeds the preview pixel limit`);
  }
});

test("garments keep their proportions inside their frame", () => {
  assert.deepEqual(containSize({ width: 500, height: 1000 }, { width: 400, height: 400 }), { width: 200, height: 400 });
  assert.deepEqual(containSize({ width: 1000, height: 500 }, { width: 400, height: 400 }), { width: 400, height: 200 });
});

test("every template background can be exported", () => {
  for (const { id, background } of STUDIO_TEMPLATES) {
    if (background.type === "gradient") assert.ok(parseLinearGradient(background.value), `${id} gradient is not understood`);
  }
  assert.deepEqual(parseLinearGradient("linear-gradient(145deg, #f5efe6 0%, #ddd2c3 100%)"), {
    angle: 145,
    stops: [{ color: "#f5efe6", offset: 0 }, { color: "#ddd2c3", offset: 1 }],
  });
  assert.equal(parseLinearGradient("url(https://example.com/x.png)"), null);
  assert.equal(parseLinearGradient("linear-gradient(90deg, #fff 0%)"), null);
});

test("gradient lines follow the CSS direction", () => {
  const near = (actual: object, expected: Record<string, number>) => {
    for (const [key, value] of Object.entries(expected)) assert.ok(Math.abs((actual as Record<string, number>)[key]! - value) < 1e-6, key);
  };
  near(gradientLine(180, { width: 100, height: 200 }), { x0: 50, y0: 0, x1: 50, y1: 200 });
  near(gradientLine(90, { width: 100, height: 200 }), { x0: 0, y0: 100, x1: 100, y1: 100 });
});
