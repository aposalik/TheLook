# TheLook Supabase foundation

This directory contains versioned database and Storage migrations for the production architecture described in [`../PRODUCTION-ARCHITECTURE.md`](../PRODUCTION-ARCHITECTURE.md).

All migrations and their purpose are listed in the [main README](../README.md#3-database--storage-initialization).

## Phase A outputs

`migrations/20261011231000_foundation.sql` creates:

- User-owned profiles and preferences
- Avatars and wardrobe metadata
- Saved looks and their items
- Render jobs and cache fingerprints
- Per-IP, per-user, and global usage counters
- Server-controlled render settings
- Private `avatars`, `wardrobe`, and `renders` Storage buckets
- Database and Storage Row-Level Security policies
- Automatic profile/preferences provisioning for new auth users

## Ownership rule

Every private row has a `user_id`. Every private object path starts with the same user ID:

```text
avatars/{user_id}/{avatar_id}.jpg
wardrobe/{user_id}/{item_id}.png
renders/{user_id}/{render_job_id}.jpg
```

RLS compares that owner to `auth.uid()`.

The app requires an account. Guest (anonymous) users created before that rule still hold the `authenticated` PostgreSQL role, so the same ownership policies protect their rows, but `web/proxy.ts` refuses their API requests.

## Local validation prerequisites

Install the Supabase CLI and start Docker Desktop, then initialize/link the local project as described by the current Supabase CLI documentation. Do not commit access tokens, project credentials, or generated local secrets.

Typical validation flow from the repository root:

```bash
supabase start
supabase db reset
supabase db lint
supabase test db
```

The tests in `tests/database` cover RLS, quotas, public links, and the calendar. CI applies every migration to an empty database and runs them.

These commands only touch the local database. Apply migrations to the hosted project before merging the code that needs them, because a merge into `main` deploys the app.

## Dashboard configuration required later

- Turn off Anonymous Sign-Ins. The app no longer creates guests, and leaving it on lets anyone create them directly through the Auth API.
- Configure Google OAuth.
- Configure verified-email authentication.
- Keep every Storage bucket private: `avatars`, `wardrobe`, `renders`, `look-previews`, and `shared-previews`. The last one has no client policies; only server routes read it.
- Add the Vercel production and preview callback URLs.
- Enable CAPTCHA/Turnstile before public launch.

## Secret boundaries

Safe in browser:

```text
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
```

Server-only:

```text
SUPABASE_SERVICE_ROLE_KEY
PERFECTCORP_KEY
GEMINI_API_KEY
RATE_LIMIT_HASH_SECRET
```

The service-role key bypasses RLS. Server code using it must verify the user's Supabase session and confirm ownership before reading or writing user data.
