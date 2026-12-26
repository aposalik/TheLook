import { createHash, randomBytes } from "node:crypto";

export type ShareExpiry = "7d" | "30d" | "never";

/** What the owner may see about a link. The token itself is only ever returned at creation. */
export type ShareStatus = { createdAt: string; expiresAt: string | null; expired: boolean };

const DAY_MS = 24 * 60 * 60 * 1000;
const EXPIRY_DAYS = new Map<unknown, number | null>([["7d", 7], ["30d", 30], ["never", null]]);
/** 32 bytes as unpadded base64url. */
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export const createShareToken = () => randomBytes(32).toString("base64url");
export const isShareToken = (value: unknown): value is string => typeof value === "string" && TOKEN_RE.test(value);
export const hashShareToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function shareExpiresAt(expiry: ShareExpiry, now = Date.now()): string | null {
  const days = EXPIRY_DAYS.get(expiry);
  return days ? new Date(now + days * DAY_MS).toISOString() : null;
}

export function isExpired(expiresAt: string | null, now = Date.now()): boolean {
  // Written as "not in the future" so an unparseable date closes the link.
  return expiresAt !== null && !(new Date(expiresAt).getTime() > now);
}

export function isShareLive(share: { revoked_at: string | null; expires_at: string | null }, now = Date.now()): boolean {
  return share.revoked_at === null && !isExpired(share.expires_at, now);
}

export function toShareStatus(row: { created_at: string; expires_at: string | null }, now = Date.now()): ShareStatus {
  return { createdAt: row.created_at, expiresAt: row.expires_at, expired: isExpired(row.expires_at, now) };
}

/** Returns null when the body is not a valid share request. */
export function parseShareRequest(body: unknown): { expiry?: ShareExpiry; refresh: boolean } | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const { expiry, refresh = false } = body as { expiry?: unknown; refresh?: unknown };
  if (typeof refresh !== "boolean") return null;
  if (expiry === undefined) return { refresh };
  return EXPIRY_DAYS.has(expiry) ? { expiry: expiry as ShareExpiry, refresh } : null;
}
