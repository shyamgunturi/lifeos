# LifeOS

**One platform to organise everyday life — with Nova, an AI assistant you can simply talk to.**

**[▶ Try the live demo, no sign-up](https://lifeos-omega-sable.vercel.app/demo)** · [Create a free account](https://lifeos-omega-sable.vercel.app/login?mode=signup)

LifeOS brings tasks, calendar, money, goals, documents and job applications into one place. Nova, the built-in assistant powered by Google Gemini, can brief you on your day, answer questions about your own data and make changes for you by voice or text. It always shows the change and waits for you to confirm before saving anything.

> Built by Shyam Gunturi (MSc Computer Science with Advanced Practice, Teesside University) as an independent project, developed with AI tools as a pair-programming partner.

---

## LifeOS 2090 (concept)

**[Open LifeOS 2090](https://shyamgunturi.github.io/shyam/2090/lifeos/)**: the same sample life as the demo, as a 3D system orbiting Nova. From the centre out: today's 24-hour dial with a live "now" hand, your tasks (overdue ones pulse coral), goals as planets with progress rings and milestone moons, this month's budgets filling up, and job applications as comets that move closer as their deadlines approach. Type or talk to Nova: "brief me", "show my goals", "add task call the bank tomorrow", "complete dentist". It uses the app's own briefing and command rules, runs entirely in the browser and doesn't touch the live app. Source in [`2090/`](2090/), tests with `node --test 2090/tests/*.mjs`.

## Design

LifeOS uses its own **Ink & Saffron** identity: a deep ink-teal background, saffron for actions and highlights, and aqua for Nova. Every text colour is checked against WCAG 2.2 AA contrast (4.5:1 or higher; body text is about 14:1), buttons use dark text on saffron, and focus outlines are clearly visible.

## Features

| Area | What it does |
| --- | --- |
| **Home** | Greeting, plain-English summary of your day, live cards for tasks, next event, monthly budget and goals, Today's focus, Upcoming and one-tap Quick actions |
| **Nova (AI assistant)** | Full-screen voice interface with an animated orb. Speech in, speech out, conversation mode, on-device commands ("brief me", "open finance") and Gemini for everything else. Proposed changes need an explicit "confirm" |
| **Tasks** | Create, prioritise, complete and search tasks |
| **Calendar** | Month view, daily schedule, events plus tasks with due dates |
| **Finances** | Income and expenses, monthly category budgets, spending breakdown |
| **Goals** | Goals with progress and milestones |
| **Documents** | Private uploads to Supabase Storage, organised by category |
| **Career** | Job and internship tracker from Saved → Applied → Interview → Offer / Rejected, with "Prep with Nova" |
| **Insights** | Completion rate, tasks by category, 7-day load, income vs spending, goal progress, auto-written highlights |
| **Settings** | Username, accessibility, Nova voice options, keyboard shortcuts |
| **Accounts** | Sign up with username, email confirmation that works on any device, forgot password, "keep me signed in", password-manager support |
| **Public demo** | `/demo` opens the full app with sample data and no account. Changes stay in the visitor's browser (reset any time), Nova answers from the sample data through a rate-limited route, and AI-proposed changes go through the same validation as the real app |
| **Accessibility** | High contrast, larger text, reduced motion, readable font, full keyboard use, screen-reader announcements, skip link, focus-trapped dialogs |
| **Installable app** | Install from Chrome, Edge or Safari on Windows, Mac, Android or iPhone, with its own icon and window. An in-app "Install LifeOS" button, a service worker that opens an offline screen when there is no connection, and no personal data cached on the device |

Keyboard: **Ctrl/⌘ + J** opens Nova · **Ctrl/⌘ + K** opens search and commands · **Alt + A** opens accessibility settings.

## Tech stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Lucide icons
- **Backend:** Supabase (Auth, PostgreSQL with Row Level Security, Storage)
- **AI:** Google Gemini via `@google/genai`, called only from server routes
- **Voice:** Web Speech API, with a Gemini speech-to-text fallback (raw microphone capture → 16 kHz WAV → `/api/ai/transcribe`) for browsers or networks where the built-in service is unavailable

## How Nova works

```
voice / text ──► on-device intent?  ──yes──► navigate, briefing, settings (instant)
                       │ no
                       ▼
          /api/ai/chat  (server)
          • loads the user's own records (RLS-scoped)
          • Gemini returns JSON: { answer, action? }
                       │
                       ▼
     confirmation card ── "confirm" ──► /api/ai/action (server)
                                         • whitelists fields per entity
                                         • validates values
                                         • writes with user_id = signed-in user
                       │
                       ▼
     "lifeos:data-changed" event ─► every open module refreshes
```

The Gemini API key never reaches the browser, and the model can only *propose* actions. The server validates every change, and the user approves each one.

## Getting started

1. **Install:** `npm install`
2. **Environment:** copy `.env.example` to `.env.local` and fill in your own keys:
   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
   GEMINI_API_KEY=...
   GEMINI_MODEL=gemini-2.5-flash   # optional
   ```
3. **Database:** in Supabase → SQL Editor, run:
   - `supabase/career_applications.sql`, which creates the Career table
   - `supabase/security.sql`, which enforces owner-only Row Level Security on every table and makes the documents bucket private
   - `supabase/plans.sql` (after security.sql), which adds plans, the daily Nova allowance and document limits, all enforced by the database
   - `supabase/delete_account.sql`, which lets users delete their account from Settings
4. **Auth URLs:** in Supabase → Authentication → URL Configuration:
   - set **Site URL** to `http://localhost:3000`
   - add `http://localhost:3000/**` to **Redirect URLs**
   - add your production URL too once deployed
5. **Run:** `npm run dev`, then open http://localhost:3000

Optional, for the most reliable email links: in Authentication → Emails, point the **Confirm signup** link to
`{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email`
and the **Reset password** link to
`{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`.

## Project structure

```
src/
  app/
    api/ai/chat        Gemini chat + action proposals
    api/ai/action      validated database changes
    api/ai/transcribe  Gemini speech-to-text fallback
    auth/callback      email confirmation / reset links
    login, reset-password
    dashboard-client.tsx   app shell, navigation, tasks
  components/
    home/              Home screen
    nova/              assistant, orb, speech, palette, accessibility, mobile nav
    *-panel.tsx        Calendar, Finances, Goals, Documents, Career, Insights, Settings, Nova Chat
  lib/                 Supabase clients, Gemini helpers, session preference
supabase/              SQL for the Career table and security policies
```

## What I learned

Building LifeOS meant working through real problems:

- Tailwind/Turbopack dependency conflicts
- session handling across server and client
- cross-device email confirmation
- Gemini rate limits and malformed JSON
- keeping several modules in sync after AI-made changes
- making voice input work on networks where the browser's speech service is blocked

Each problem is handled in the code above.

## Roadmap

- Unique usernames (profiles table) and sign-in by username
- Light theme
- Reminders and notifications from Nova
- Deploy to Vercel with a demo account
