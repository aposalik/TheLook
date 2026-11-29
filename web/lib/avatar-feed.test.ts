import assert from "node:assert/strict";
import test from "node:test";
import {
  avatarFeedRowToItem,
  parseAvatarFeedQuery,
  AVATAR_FEED_PAGE_SIZE,
  AVATAR_FEED_MAX_PAGE_SIZE,
  AVATAR_FEED_COLUMNS,
} from "./avatar-feed";

test("bounds avatar pagination and exposes only feed columns", () => {
  assert.deepEqual(parseAvatarFeedQuery(new URLSearchParams({ offset: "24", limit: "999" })), {
    offset: 24,
    limit: AVATAR_FEED_MAX_PAGE_SIZE,
  });
  assert.deepEqual(parseAvatarFeedQuery(new URLSearchParams({ offset: "-4", limit: "0" })), {
    offset: 0,
    limit: 1,
  });
  assert.equal(parseAvatarFeedQuery(new URLSearchParams()).limit, AVATAR_FEED_PAGE_SIZE);
  assert.equal(AVATAR_FEED_COLUMNS, "id,storage_path,created_at");
});

test("maps a selective avatar row to a signed feed item", () => {
  assert.deepEqual(avatarFeedRowToItem({
    id: "10000000-0000-0000-0000-000000000001",
    storage_path: "owner/avatar.jpg",
    created_at: "2026-11-29T12:00:00.000Z",
  }, "https://storage.example/signed"), {
    id: "10000000-0000-0000-0000-000000000001",
    storagePath: "owner/avatar.jpg",
    url: "https://storage.example/signed",
  });
});
