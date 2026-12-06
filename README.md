# Check the Dash

One shared place for parents and the people they look after: documents, dates, and who owes what.

This repository holds the public landing page and waitlist, and the app in `web/`.

## What's here

- `index.html`: the landing page
- `turning-18-checklist.html` and `turning-18-checklist.pdf`: the free checklist
- `api/waitlist.js`: saves a waitlist sign-up as a contact in Resend
- `assets/`: images
- `web/`: the Check the Dash app (Next.js + Supabase). It is a separate Vercel project; see `web/README.md`.

## Hosting

Deployed on Vercel as a static site with one serverless function. The function needs two environment variables in the Vercel project:

- `RESEND_API_KEY`
- `RESEND_WAITLIST_SEGMENT_ID`
