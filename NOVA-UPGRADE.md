# LifeOS 2.0 — Nova upgrade

This upgrade adds **Nova**, a voice-first AI assistant, a command palette, a new futuristic interface layer and a full accessibility system. No new npm packages are needed: everything uses built-in browser APIs and the libraries already in `package.json`.

## Run it

1. Unzip over (or next to) your existing project and copy your own `.env.local` into the folder. It is deliberately **not** included in this zip.
2. `npm install` (only needed if `node_modules` is missing)
3. `npm run dev` and open http://localhost:3000 in **Chrome or Edge** (best voice support).

No database changes are required. Nova uses your existing tables and your existing `/api/ai/chat` and `/api/ai/action` routes.

## Update 4 — final polish

- **One design everywhere:** Tasks, Calendar, Finances, Goals, Documents and Nova Chat now use the same glass cards, gradient buttons and inputs as Home. Dropdowns and date pickers are dark too.
- **Forgot password:** a "Forgot password?" link on sign-in sends a reset email, and `/reset-password` lets you choose a new password. Optional email template: see README.
- **Security script:** `supabase/security.sql` turns on owner-only Row Level Security for every table and makes the documents bucket private. Run it once before going public. The last query shows a check table.
- **Nova can manage job applications:** for example, "Add a job application for Software Engineer Intern at Monzo, status applied". The Career page refreshes automatically.
- **Installable app:** new LifeOS icon, web app manifest, and phone home-screen support with shortcuts for "Talk to Nova" and "Add a task".
- **README.md:** ready for GitHub, with features, architecture, setup and what you learned.
- **Code quality:** the whole project passes TypeScript and ESLint with zero errors and zero warnings, including the original code. The unused `tasks-panel.tsx` was removed, and the task form labels are linked for screen readers.

## Update 3 — quick-access redesign

- **New Home screen:**
  - big greeting, plus a summary of your day you can read in one go
  - four tap-to-open cards: Tasks today, Next event, Monthly budget, Goals
  - a "Your AI Assistant" card with one-tap questions
  - Today's focus, where you can tick tasks off right on Home
  - Upcoming for the next 7 days
  - **Quick actions:**
    - Add task
    - Add event
    - Add expense
    - Upload document
    - New goal
    - Track a job
    - Brief me
    - Insights
- **Quick actions open the form directly:** "Add expense" opens Finances with the expense form already open.
- **Simpler menu**, grouped into Everyday, Grow and Assistant, with friendly names (Home, Calendar, Finances, Nova Chat).
- **New: Career:**
  - track job and internship applications through Saved → Applied → Interview → Offer / Rejected
  - deadlines, links and notes
  - "Prep with Nova" for interviews
  - **one-time setup:** run `supabase/career_applications.sql` in the Supabase SQL Editor. The app also shows the SQL with a Copy button if the table is missing.
- **New: Insights:** completion rate, tasks by category, your next 7 days, income vs spending over 6 months, spending by category and goal progress, with plain-English highlights.
- **New: Settings:**
  - username
  - accessibility switches
  - Nova voice: spoken replies, and Browser or Gemini recognition
  - keyboard shortcuts
  - sign out
- **Phone layout:** a bottom bar with Home, Tasks, Nova (centre), Calendar and More.

## Update 2 — accounts, email confirmation and voice fallback

- **New login page:**
  - matches the Nova look
  - **Username** field on sign-up, stored in your Supabase profile and used for "Good evening, <username>" and by Nova
  - password strength meter and show/hide button
  - "Keep me signed in" (on by default)
  - clear error messages
  - a **Resend confirmation email** button
- **Password saving:** the fields now carry the right autocomplete hints, so Chrome and Edge offer to save your password and fill it in next time.
- **Staying signed in:** Supabase sessions last for weeks. Untick "Keep me signed in" on a shared computer and you're signed out when the browser closes. The duplicate root `proxy.ts` was removed. Keep only `src/proxy.ts`, so if you copy files over an old folder, **delete the root `proxy.ts`**.
- **Email confirmation fixed:** `/auth/callback` now handles every link type. If a link is opened on another device or in the Gmail app, you land on the sign-in page with "Your email is confirmed" instead of an error. Expired or used links show a friendly message with a resend option.
- **Voice works without Google's speech service:** if the browser's speech recognition fails ("network" error), is blocked, or doesn't exist (Firefox), Nova switches automatically to **Gemini voice**. It records you, stops when you pause, and transcribes through the new `/api/ai/transcribe` route. You can switch engines with the "Browser voice / Gemini voice" button in Nova's top bar.

### One-time Supabase settings (2 minutes)

1. Supabase dashboard → **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:3000` (your deployed URL later)
   - **Redirect URLs:** add `http://localhost:3000/**`
2. Optional, for the most reliable links: **Authentication → Emails → Confirm signup**. Replace the link in the template with:
   `<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email">Confirm your email</a>`
   This link signs the user in on any device or browser.

## What's new

### Nova — voice AI assistant
- **Talk or type.** Press **Ctrl/⌘ + J**, click the floating Nova button, or click the orb on the Overview page.
- **Full-screen HUD** with an animated, sound-reactive orb that changes for idle, listening, thinking, speaking and error states.
- **Spoken replies** using the browser's speech engine. Toggle them with "Voice on/off" or by saying "mute" or "unmute".
- **Conversation mode.** If you spoke your request and Nova asks you something back, the mic reopens on its own so you can just say "confirm".
- **Voice-confirmed actions.** Nova proposes changes (tasks, events, goals, milestones, transactions, budgets) through Gemini. Nothing is saved until you say "confirm" or press Confirm. Saying "cancel" discards it.
- **Instant on-device commands** that need no AI call:
  - "brief me" / "what's on today"
  - "open finance", "show my tasks"
  - "what time is it"
  - "high contrast on", "bigger text"
  - "new task"
  - "help"
- **Daily briefing** built from your own tasks, events and goals: what's still ahead today, what's due or overdue, the task to start with, and your leading goal.
- **Hands-free mode (optional).** When it's on, Nova listens in the background for its name ("Nova, plan my day"). It's off by default.
- **Shared memory.** Nova saves to the same chat history as the AI Assistant page.
- **Voice mode on the server.** `chat/route.ts` accepts `voice: true` and tells Gemini to reply in short, speakable sentences with no markdown.

### Command palette — Ctrl/⌘ + K
- Jump to any page, run actions ("New task", "Brief me", "Plan my day") or toggle accessibility settings.
- Search your open tasks.
- Type any question and choose **Ask Nova**.
- Fully keyboard-driven (↑ ↓ Enter Esc) with ARIA combobox/listbox semantics.

### New interface
- **Aurora background:** slow-moving light fields and a fading grid behind the whole app.
- **Glass sidebar and header**, and a glowing active-page indicator.
- **Command Deck** hero on the Overview page:
  - Nova's orb and a live clock
  - a written briefing
  - Next up / Focus / Due today / Overdue read-outs
  - quick actions and a progress bar
- System font stack instead of Arial.

### Accessibility (Alt + A)
- **High contrast:** stronger text and borders, yellow focus rings, effects removed.
- **Larger text:** the whole interface scales up by 15%.
- **Reduce motion:** respects your operating system's setting automatically and can also be forced on.
- **Readable font:** wider letter, word and line spacing.
- **Spoken replies** on or off.
- Settings are saved on the device.
- **Keyboard and screen reader support:**
  - skip-to-content link
  - visible focus rings everywhere
  - `aria-current` on the navigation
  - focus-trapped dialogs that close with Escape
  - a live region that announces Nova's replies and setting changes
  - the task form is now a labelled dialog

## Files

New, in `src/components/nova/`:

| File | Purpose |
| --- | --- |
| `nova.tsx` | The assistant: HUD, conversation, actions, hotkeys, wake word |
| `nova-orb.tsx` | Canvas-animated orb |
| `speech.ts` | Speech recognition and synthesis hooks, microphone level |
| `intents.ts` | On-device command matching |
| `briefing.ts` | Daily briefing generator |
| `command-palette.tsx` | Ctrl/⌘ + K palette |
| `command-deck.tsx` | Overview hero |
| `accessibility.tsx` | Settings provider, panel, focus trap, live announcer |

Changed:
- `src/app/dashboard-client.tsx`: mounts everything; new header buttons; Command Deck on the Overview page; accessible task dialog.
- `src/app/globals.css`: Nova theme and accessibility modes, inside `@layer components`.
- `src/app/api/ai/chat/route.ts`: optional voice mode.

## Browser notes
- **Voice input:** works in Chrome, Edge and Safari. Firefox has no speech recognition, so typing still works there. In Chrome, speech-to-text is processed by Google's speech service.
- **Voice output:** works in all modern browsers. Voice quality depends on the voices installed on the device. On Windows, Edge's "Online (Natural)" voices sound best.
- **Microphone:** the browser asks for permission the first time you use the mic.
