import type { LookSnapshot } from "./look-snapshot";

export type BoardRole = "owner" | "editor" | "viewer";
export type InviteRole = Exclude<BoardRole, "owner">;

/** Mirrors the limits enforced by the boards migration. */
export const BOARD_LIMITS = { title: 80, description: 500, displayName: 40, comment: 1000, members: 20, looks: 100, inviteDays: 14 };

export type BoardSummary = { id: string; title: string; description: string; role: BoardRole; displayName: string; memberCount: number; lookCount: number; updatedAt: string };
export type BoardMember = { userId: string; role: BoardRole; displayName: string };
export type BoardLook = { id: string; addedBy: string; snapshot: LookSnapshot; createdAt: string };
export type BoardInvite = { id: string; role: InviteRole; expiresAt: string; maxUses: number; uses: number };
export type BoardDetail = {
  id: string;
  title: string;
  description: string;
  role: BoardRole;
  userId: string;
  members: BoardMember[];
  looks: BoardLook[];
  invites: BoardInvite[];
};
export type BoardComment = { id: string; authorId: string; body: string; createdAt: string };
export type InvitePreview = { boardTitle: string; inviterName: string; role: InviteRole; joinedBoardId: string | null };

export class BoardError extends Error {
  constructor(message: string, readonly status: 400 | 403 | 404 | 409 | 500) {
    super(message);
    this.name = "BoardError";
  }
}

const INVITE_INVALID = "This invite link is not valid. It may have expired, been used up or been switched off. Ask for a new one.";

const DATABASE_ERRORS = new Map<string, [message: string, status: BoardError["status"]]>([
  ["permanent_account_required", ["Boards need a permanent account.", 403]],
  ["board_not_found", ["This board is not available.", 404]],
  ["board_forbidden", ["Your role on this board does not allow that.", 403]],
  ["board_look_not_found", ["This outfit is no longer on the board.", 404]],
  ["source_look_not_found", ["That Manual Outfit was not found.", 404]],
  ["comment_not_found", ["This comment no longer exists.", 404]],
  ["member_not_found", ["This person is no longer on the board.", 404]],
  ["invite_not_found", ["This invite no longer exists.", 404]],
  ["invite_invalid", [INVITE_INVALID, 404]],
  ["owner_is_fixed", ["The owner cannot leave or change role. Delete the board instead.", 409]],
  ["board_limit_reached", ["You can own up to 20 boards. Delete one first.", 409]],
  ["member_limit_reached", ["This board is full (20 people).", 409]],
  ["look_limit_reached", ["This board is full (100 outfits).", 409]],
  ["comment_limit_reached", ["This outfit has reached 200 comments.", 409]],
  ["invite_limit_reached", ["Too many invite links were created for this board. Try again in a few days.", 409]],
]);

/** Only messages raised on purpose are translated; anything else stays generic. */
export function boardErrorFromDatabase(message: string): BoardError {
  const known = DATABASE_ERRORS.get(message);
  return known ? new BoardError(...known) : new BoardError("Something went wrong with this board. Please try again.", 500);
}

// Postgres rejects NUL, and bidi controls can disguise a name. Newlines are handled separately.
const UNSAFE_CHARS_RE = /(?!\n)[\p{Cc}\p{Bidi_Control}]/gu;

function cleanText(value: unknown, label: string, max: number, options: { required: boolean; multiline: boolean }): string {
  if (value === undefined && !options.required) return "";
  if (typeof value !== "string") throw new BoardError(`${label} must be text.`, 400);
  const normalized = value.replace(/\r\n?/g, "\n").replace(UNSAFE_CHARS_RE, " ");
  const text = (options.multiline ? normalized : normalized.replace(/\s+/g, " ")).trim();
  if (options.required && !text) throw new BoardError(`${label} is required.`, 400);
  if (text.length > max) throw new BoardError(`${label} can be at most ${max} characters.`, 400);
  return text;
}

export function parseBoardDetails(body: Record<string, unknown>): { title: string; description: string } {
  return {
    title: cleanText(body.title, "Board name", BOARD_LIMITS.title, { required: true, multiline: false }),
    description: cleanText(body.description, "Description", BOARD_LIMITS.description, { required: false, multiline: true }),
  };
}

export const parseDisplayName = (value: unknown) => cleanText(value, "Display name", BOARD_LIMITS.displayName, { required: true, multiline: false });
export const parseComment = (value: unknown) => cleanText(value, "Comment", BOARD_LIMITS.comment, { required: true, multiline: true });

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseId(value: unknown): string {
  if (typeof value !== "string" || !UUID_RE.test(value)) throw new BoardError("Invalid id.", 400);
  return value.toLowerCase();
}

export function parseInviteRole(value: unknown): InviteRole {
  if (value !== "editor" && value !== "viewer") throw new BoardError("Role must be editor or viewer.", 400);
  return value;
}

function parseCount(value: unknown, label: string, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > max) throw new BoardError(`${label} must be between 1 and ${max}.`, 400);
  return value;
}

export function parseInviteOptions(body: Record<string, unknown>): { role: InviteRole; expiresInDays: number; maxUses: number } {
  return {
    role: parseInviteRole(body.role),
    expiresInDays: parseCount(body.expiresInDays, "Expiry in days", BOARD_LIMITS.inviteDays),
    maxUses: parseCount(body.maxUses, "Number of uses", BOARD_LIMITS.members),
  };
}

const INVITE_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export function parseInviteToken(value: unknown): string {
  if (typeof value !== "string" || !INVITE_TOKEN_RE.test(value)) throw boardErrorFromDatabase("invite_invalid");
  return value;
}

/**
 * Remembers an invite while its recipient is away at Google or in a confirmation email.
 * Scoped to the callback path so the token is not sent with every other request.
 */
export const INVITE_COOKIE = "thelook_board_invite";
export const INVITE_COOKIE_PATH = "/auth/callback";

export function invitePathFromCookie(value: string | undefined): string | null {
  return value && INVITE_TOKEN_RE.test(value) ? `/boards/join/${value}` : null;
}

export function isInviteOpen(invite: { revokedAt: string | null; expiresAt: string; uses: number; maxUses: number }, now: number): boolean {
  return invite.revokedAt === null && Date.parse(invite.expiresAt) > now && invite.uses < invite.maxUses;
}

export const canAddLooks = (role: BoardRole) => role !== "viewer";
export const canRemoveLook = (role: BoardRole, isMine: boolean) => role === "owner" || (role === "editor" && isMine);
export const canDeleteComment = (role: BoardRole, isMine: boolean) => role === "owner" || isMine;
