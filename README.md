This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Supabase setup for agent runs

The agent execution flow uses Supabase Auth and per-user row-level security. No service-role key is used by the app.

1. Create a Supabase project on the free tier.
2. In the Supabase SQL Editor, run `supabase/migrations/20261207000000_agent_execution.sql`.
3. Use `.env.example` as a reference and add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the project's Connect/API settings to your existing `.env.local`. Do not overwrite that file; keep your existing `GEMINI_API_KEY`.
4. Ensure Email/password sign-in is enabled in Supabase Auth, then restart the Next.js dev server and create an account in HAPPY Agent.

The job analysis flow extracts job details from LinkedIn, Naukri, or Indeed, saves the job and its execution stages to the signed-in user's account, and waits for the user to review and confirm the details. After confirmation, the app can search Hunter for relevant public professional contacts and verified emails (up to 10 per job). Hunter's free plan currently advertises 50 monthly credits; availability and coverage depend on the account and Hunter's data.

1. Sign up for a Hunter account and create an API key from its dashboard.
2. Add `HUNTER_API_KEY` to `.env.local` without sharing it in chat or committing it.
3. Run `supabase/migrations/20261207010000_referral_outreach.sql` in the Supabase SQL Editor.
4. Restart the app. In **Jobs → Run Agent**, analyze a listing, review the extracted details, and click **Confirm details & find contacts**.

Contacts are ranked from their listed role, department, seniority, LinkedIn profile presence, and Hunter's email confidence. Only Hunter records marked `valid` should be considered eligible for email outreach. The current milestone prepares a LinkedIn message and opens the person's profile for user-assisted outreach; it does not automate LinkedIn actions. Gmail OAuth sending and replies are not connected yet, so the app does not send emails.

## LinkedIn link-only job analysis

LinkedIn link-only analysis uses a local Chrome extension to read the visible job description in the same browser profile where you are signed in. The extension does not read or store cookies or passwords. It sends the job text to HAPPY Agent, which submits it to the configured Gemini API and saves the analysis to your Supabase account.

1. In Chrome, open `chrome://extensions` and enable Developer mode.
2. Select **Load unpacked** and choose the repository's `browser-extension` folder.
3. Keep Chrome signed in to LinkedIn and open HAPPY Agent at `http://localhost:3000` in the same Chrome profile. Refresh HAPPY Agent after loading the extension.
4. In **Jobs → Run Agent**, paste a LinkedIn job URL and leave the description field empty. Click **Run Agent**.

The extension opens the LinkedIn job in a background tab and reads its visible job details. It does not bypass login prompts, CAPTCHAs, or other access restrictions. If LinkedIn does not expose the description, open the posting and paste its description into HAPPY Agent.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
