import assert from "node:assert/strict";
import test from "node:test";
import { createShareToken, hashShareToken, isShareLive, isShareToken, parseShareRequest, shareExpiresAt, toShareStatus } from "./look-share";

const NOW = Date.parse("2026-12-26T12:00:00Z");

test("new tokens carry 32 bytes, pass validation and are stored only as a sha256", () => {
  const token = createShareToken();
  assert.equal(Buffer.from(token, "base64url").length, 32);
  assert.ok(isShareToken(token));
  assert.notEqual(createShareToken(), token);
  assert.match(hashShareToken(token), /^[0-9a-f]{64}$/);
  assert.equal(hashShareToken("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("malformed tokens are rejected before any lookup", () => {
  const token = "a".repeat(43);
  for (const value of ["", token.slice(1), `${token}a`, `${token}\n`, `${token.slice(1)}=`, `${token.slice(1)}/`, `${token.slice(3)}%2e`, undefined, [token]]) {
    assert.equal(isShareToken(value), false, JSON.stringify(value));
  }
});

test("a link closes at its expiry instant, when revoked, and when its date is unreadable", () => {
  const at = (offset: number) => new Date(NOW + offset).toISOString();
  assert.equal(isShareLive({ revoked_at: null, expires_at: null }, NOW), true);
  assert.equal(isShareLive({ revoked_at: null, expires_at: at(1) }, NOW), true);
  assert.equal(isShareLive({ revoked_at: null, expires_at: at(0) }, NOW), false);
  assert.equal(isShareLive({ revoked_at: null, expires_at: "garbage" }, NOW), false);
  assert.equal(isShareLive({ revoked_at: at(-1), expires_at: at(1) }, NOW), false);
  assert.equal(isShareLive({ revoked_at: at(-1), expires_at: null }, NOW), false);
});

test("expiry choices map to dates, and never means no date", () => {
  assert.equal(shareExpiresAt("7d", NOW), "2027-01-02T12:00:00.000Z");
  assert.equal(shareExpiresAt("30d", NOW), "2027-01-25T12:00:00.000Z");
  assert.equal(shareExpiresAt("never", NOW), null);
});

test("owner status exposes no token, snapshot or image path", () => {
  const row = { created_at: "2026-12-01T00:00:00Z", expires_at: "2026-12-08T00:00:00Z", token_hash: "x", image_path: "y", snapshot: {} };
  assert.deepEqual(toShareStatus(row, NOW), { createdAt: row.created_at, expiresAt: row.expires_at, expired: true });
});

test("share requests accept only known expiries and a boolean refresh", () => {
  assert.deepEqual(parseShareRequest({}), { refresh: false });
  assert.deepEqual(parseShareRequest({ expiry: "7d", image_path: "forged" }), { expiry: "7d", refresh: false });
  assert.deepEqual(parseShareRequest({ refresh: true }), { refresh: true });
  for (const body of [null, [], "7d", { expiry: "1y" }, { expiry: null }, { expiry: 7 }, { expiry: "constructor" }, { refresh: "yes" }]) {
    assert.equal(parseShareRequest(body), null, JSON.stringify(body));
  }
});
