# TheLook web application

The Next.js 16 application lives in this directory. Project overview, architecture, setup, privacy notes, and contribution workflow are documented in the [repository README](../README.md). The current HackTown audit and submission checklist are in [PROJECT-STATUS.md](../PROJECT-STATUS.md).

## Development

```bash
npm ci
cp .env.local.example .env.local
npm run dev
```

Open <http://localhost:3000>.

Use `MOCK=1` in `.env.local` for credit-free UI development. Never commit `.env.local` or expose API credentials in browser code.

## Hosted Supabase Auth setup

1. Add the Project URL and **publishable** key to `web/.env.local` using `.env.local.example`.
2. In Google Cloud, create an OAuth client of type **Web application**. Its only redirect URI is Supabase's own callback, `https://<project-ref>.supabase.co/auth/v1/callback`.
3. In Supabase Dashboard → Authentication → Providers, enable Google with that client's ID and secret, and turn **Email** and **Anonymous sign-ins** off.
4. Under Authentication → URL Configuration, set the Site URL to the deployed address and add `http://localhost:3000/**` to the redirect URLs. The app adds the current page to its callback address, so an exact URL without the wildcard does not match, and Supabase sends people to the Site URL instead.

Google is the only way to sign in. Keep the Email provider off: hiding a form does not stop anyone from calling the Supabase API. Supabase also links a Google sign-in to an existing account with the same address, so a password someone else set on that address would keep working.

## Checks

```bash
npm run lint
npx tsc --noEmit
npm run build
npm run test:recommend
npm run eval:recommend
```
