# Happpy / HAPPY Agent — Job Search & Project Sales Assistant

A **Next.js 16 + Supabase + Google Gemini** workspace supporting two switchable modes inside one unified engine:

1. **Personal Job Search** — Multi-source live jobs (Himalayas, Remotive, Arbeitnow), AI resume autofill, URL/JD extraction with fit scoring, recruiter/hiring-manager/peer discovery, multi-step referral outreach sequences, cover letters, and application funnel tracking.
2. **Project Sales** — Lead/RFP/Upwork/company intake, ICP & budget/scope/pain-point extraction, buyer decision-maker discovery (Founder, CEO, CTO, VP, Growth), case study matching, AI proposal outlines, multi-step cold outreach sequences, and a Kanban deal pipeline.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Environment Variables

Copy `.env.example` to `.env.local` and configure:

- `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (required for auth and per-user RLS storage)
- `GEMINI_API_KEY` (required for analysis, fit scoring, resume parsing, AI rewrite, cover letters, proposals, and sequences)
- `HUNTER_API_KEY` (optional; enables domain-first contact discovery; manual contacts + LinkedIn People search fallback always work)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TOKEN_ENCRYPTION_KEY` (optional; checked by `/api/integrations/gmail/status` for future direct Gmail OAuth sending)

## Supabase Migrations

Run these SQL migrations in order in the Supabase SQL Editor:

1. `supabase/migrations/20261207000000_agent_execution.sql`
2. `supabase/migrations/20261207010000_referral_outreach.sql`
3. `supabase/migrations/20261230000000_dual_mode_enhancements.sql` (adds dual-mode `job_search` / `project_sales` fields, `company_domain`, contact personas, 5-step outreach sequences, and persisted `user_profiles`, `user_settings`, `user_saved_opportunities`, and `user_activities` tables)

## Chrome Extension (v2)

The `browser-extension/` folder supports both:
- Background LinkedIn job description reading when leaving the description blank in **Run Agent**
- One-click popup **Capture Current Tab** for LinkedIn jobs, LinkedIn company/post leads, Indeed, Naukri, Upwork, and web pages
- Configurable **App Origin** URL stored in `chrome.storage.sync` (defaults to `http://localhost:3000`)

Load it unpacked in `chrome://extensions` with Developer Mode enabled.

## Architecture Overview

- `components/workspace-app.tsx` — Dual-mode workspace shell, Supabase sync, and extension bridge
- `components/overview-view.tsx` — Live account metrics, quick-launch agent bar, and Next Moves
- `components/opportunities-view.tsx` — `All Jobs`/`All Leads`, `HAPPY Referrals`/`Quick Pitch`, `Queue`, and `Run Agent`
- `components/run-agent-panel.tsx` — Extraction review editor, domain-first Hunter lookup, persona badges, manual contacts, and run resume
- `components/outreach-panel.tsx` — Multi-step Email/LinkedIn outreach builder with Gemini rewrite, cover letter/proposal outline, and sequence generation
- `components/activity-view.tsx` — Table & Kanban Pipeline board with inline stage updates and deal value tracking
- `components/profile-view.tsx` — Job Search profile (+ AI Resume Autofill) and Project Sales Services/ICP (+ Case Studies)
- `components/configure-view.tsx` — Templates (+ Gemini Rewrite + variable chips), Auto Reply, Connected Accounts status, and sequence defaults
- `app/api/ai/rewrite/route.ts` & `app/api/ai/parse-resume/route.ts` — Gemini writing & resume parsing endpoints
- `app/api/agent/runs/[id]/outreach/route.ts` — Multi-step outreach persistence wired to `agent_outreach`
- `app/api/workspace/route.ts` — Unified RLS-scoped CRUD for profiles, settings, saved opportunities, and activities
