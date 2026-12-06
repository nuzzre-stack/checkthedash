# Check the Dash app

The paid app: parents, a second parent, and the people they look after.
It lives in this `web/` folder so the landing page at the top of the repo keeps
deploying exactly as before. It is its own Vercel project and will be served at
`app.checkthedash.com`.

Built with Next.js (on Vercel) and Supabase (accounts, database, files).
Stripe payments, Resend reminder emails and the App Store / Google Play apps
come in later milestones.

## How data is kept apart

Every table uses Supabase row-level security, so the database itself refuses
to show one family's data to anyone else. The rules are in
`supabase/migrations/` and are tested in `supabase/tests/rls_test.sql`:

- Parents must finish two-step sign-in (password plus a 6-digit code from an
  authenticator app) before they can see or change anything.
- A person's own login sees only their own page.
- A family has at most two parents and one account belongs to one family.
- Billing fields can't be changed from the browser.
- No Social Security numbers or card numbers are stored.

## Run it on your computer

1. Copy `.env.example` to `.env.local` and fill in the Supabase values.
2. `npm install`
3. `npm run dev`, then open http://localhost:3000

## Checks

- `npm test`: small unit tests
- `npm run typecheck`
- `npm run test:db`: the database security tests, on a throwaway local
  Postgres (needs Postgres installed; run as a normal user, not root)
