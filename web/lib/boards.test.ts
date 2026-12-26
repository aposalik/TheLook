import assert from "node:assert/strict";
import test from "node:test";
import {
  BoardError,
  boardErrorFromDatabase,
  canAddLooks,
  canDeleteComment,
  canRemoveLook,
  invitePathFromCookie,
  isInviteOpen,
  parseBoardDetails,
  parseComment,
  parseDisplayName,
  parseId,
  parseInviteOptions,
  parseInviteToken,
} from "./boards";

const TOKEN = `${"A".repeat(42)}-`;
const BIDI_OVERRIDE = String.fromCharCode(0x202e);
const NUL = String.fromCharCode(0);
const ROLES = ["owner", "editor", "viewer"] as const;
const status = (expected: number) => (error: unknown) => error instanceof BoardError && error.status === expected;

test("display names lose characters that could disguise or break them", () => {
  assert.equal(parseDisplayName(`  Ada\n${BIDI_OVERRIDE}${NUL} Lovelace  `), "Ada Lovelace");
  assert.throws(() => parseDisplayName(`${BIDI_OVERRIDE} ${NUL}`), status(400));
  assert.throws(() => parseDisplayName("x".repeat(41)), status(400));
  assert.throws(() => parseDisplayName({ toString: () => "Ada" }), status(400));
});

test("comments keep line breaks and leave markup as plain text", () => {
  assert.equal(parseComment(` one\r\ntwo <b>${NUL} `), "one\ntwo <b>");
  assert.equal(parseComment("x".repeat(1000)).length, 1000);
  assert.throws(() => parseComment("x".repeat(1001)), status(400));
  assert.throws(() => parseComment(" \n "), status(400));
});

test("a board needs a name but not a description", () => {
  assert.deepEqual(parseBoardDetails({ title: " Client  looks " }), { title: "Client looks", description: "" });
  assert.throws(() => parseBoardDetails({ description: "x" }), status(400));
  assert.throws(() => parseBoardDetails({ title: "x", description: 5 }), status(400));
});

test("invites can never grant ownership or exceed the caps", () => {
  const valid = { role: "editor", expiresInDays: 14, maxUses: 20 };
  assert.deepEqual(parseInviteOptions(valid), valid);
  for (const change of [{ role: "owner" }, { expiresInDays: 15 }, { expiresInDays: 0 }, { expiresInDays: 1.5 }, { maxUses: 21 }, { maxUses: "1" }, { maxUses: NaN }]) {
    assert.throws(() => parseInviteOptions({ ...valid, ...change }), status(400), JSON.stringify(change));
  }
});

test("a malformed token looks exactly like an expired one", () => {
  const expired = boardErrorFromDatabase("invite_invalid");
  assert.equal(parseInviteToken(TOKEN), TOKEN);
  for (const token of ["", `${TOKEN}A`, TOKEN.slice(1), undefined, "../".padEnd(43, "A")]) {
    assert.throws(() => parseInviteToken(token), (error) => status(expired.status)(error) && (error as Error).message === expired.message);
  }
});

test("the sign-in cookie can only lead to an invite page", () => {
  assert.equal(invitePathFromCookie(TOKEN), `/boards/join/${TOKEN}`);
  assert.equal(invitePathFromCookie("//evil.example"), null);
  assert.equal(invitePathFromCookie(undefined), null);
});

test("unexpected database errors are not shown to the client", () => {
  const unexpected = boardErrorFromDatabase('duplicate key value violates unique constraint "board_looks_image_path_key"');
  assert.equal(unexpected.status, 500);
  assert.ok(!unexpected.message.includes("constraint"));
  assert.equal(boardErrorFromDatabase("board_not_found").status, 404);
});

test("roles allow exactly the documented actions", () => {
  assert.deepEqual(ROLES.map(canAddLooks), [true, true, false]);
  assert.deepEqual(ROLES.map((role) => canRemoveLook(role, true)), [true, true, false]);
  assert.deepEqual(ROLES.map((role) => canRemoveLook(role, false)), [true, false, false]);
  assert.deepEqual(ROLES.map((role) => canDeleteComment(role, true)), [true, true, true]);
  assert.deepEqual(ROLES.map((role) => canDeleteComment(role, false)), [true, false, false]);
});

test("only usable invites count as open", () => {
  const now = Date.parse("2026-12-26T12:00:00Z");
  const open = { revokedAt: null, expiresAt: "2026-12-26T12:00:01+00:00", uses: 0, maxUses: 1 };
  assert.equal(isInviteOpen(open, now), true);
  assert.equal(isInviteOpen({ ...open, uses: 1 }, now), false);
  assert.equal(isInviteOpen({ ...open, revokedAt: "2026-12-26T11:00:00+00:00" }, now), false);
  assert.equal(isInviteOpen({ ...open, expiresAt: "2026-12-26T12:00:00+00:00" }, now), false);
});

test("ids must be UUIDs", () => {
  assert.equal(parseId("00000000-0000-0000-0000-00000000000A"), "00000000-0000-0000-0000-00000000000a");
  assert.throws(() => parseId("1 or 1=1"), status(400));
});
