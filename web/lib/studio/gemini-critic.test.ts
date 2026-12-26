import assert from "node:assert/strict";
import test from "node:test";
import { parseManualGeminiCritique } from "./gemini-critic";

const valid = { summary: "A balanced casual outfit with a clear visual hierarchy.", visualScores: { color: .8, silhouette: .7, composition: .9, occasion: .75 }, strengths: ["The neutral palette feels cohesive."], issues: [{ code: "shoe-contrast", itemIds: ["shirt"], message: "A darker shoe would add grounding." }], suggestions: [{ role: "shoe", reason: "Try a darker shoe for more visual weight." }], styleTags: ["casual", "neutral"], confidence: .82 };
test("accepts bounded critique with known immutable items and roles", () => { const critique = parseManualGeminiCritique(valid, ["shirt", "jeans"]); assert.equal(critique.engineVersion, "gemini-manual-v1"); assert.equal(critique.confidence, .82); });
test("rejects unknown item references, score overflow, and invalid suggestion roles", () => { assert.throws(() => parseManualGeminiCritique({ ...valid, issues: [{ ...valid.issues[0], itemIds: ["invented"] }] }, ["shirt"]), /unknown item/); assert.throws(() => parseManualGeminiCritique({ ...valid, visualScores: { ...valid.visualScores, color: 1.1 } }, ["shirt"]), /color invalid/); assert.throws(() => parseManualGeminiCritique({ ...valid, suggestions: [{ role: "hat", reason: "No." }] }, ["shirt"]), /role invalid/); });
