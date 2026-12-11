# Project memory

## Product intent & audience

- NEXUS GAMING: cyber/esports tournament hub for competitive mobile/PC gamers (Free Fire, BGMI, sci-fi royale, tactical FPS, cyber racing).
- Core flows: squad registration (2–5 members) → admin approval → email notifications; plus arcade mini-games, tournaments schedule, leaderboard, news, contact.
- Audience split: players (register, play arcade games) and a single admin (dashboard for approvals + tournament CRUD/bulk import).

## Brand personality & voice

- Futuristic esports energy; "JARVIS" AI voice assistant persona (Gemini-powered) as an in-app assistant.
- Status semantics: green = approved, amber = pending, rose = rejected.

## Visual design & UX direction

- Near-black bg (#07060B), off-white text (#F4F1FA), cyan/teal primary accent, magenta-purple neon glows on buttons/cards.
- Fonts: Barlow Condensed (headings), Plus Jakarta Sans (body), JetBrains Mono (code-style labels).
- Cinematic intro video, hero, 3D holographic exosuit section, neon card/button styling.
- Synthesized Web Audio sound engine (no audio files) for mini-games: beeps, two-tone "eat," win fanfare, game-over buzz; global mute flag exists in code but no UI toggle.

## Decisions, constraints & rationale

- Framework: Vite + React SPA; not a git repo (Bolt Version History is the rollback mechanism).
- Firebase: project `nexus-gaming-a23f6`; Email/Password auth (Google sign-in prepared but unused); single hard-coded admin UID gates the Admin Dashboard; Realtime Database in Asia-Southeast1 with strict per-user ownership rules; tournaments public-read/admin-write.
- Registration backend: verifies login token, validates server-side (captain email must match verified account email), idempotency key prevents duplicates, writes "pending" status. Admin approval is a secure atomic pending→approved transition (prevents double approvals/emails).
- Two parallel email pipelines (intentional per docs, but a consolidation candidate):
  1. Approval emails via **Resend** (needs `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, Firebase service-account secrets).
  2. Registration notifications via **Gmail/Google Apps Script**: Cloudflare Durable Object outbox Worker, HMAC-SHA256-signed events, retry/backoff (10 attempts / 24h), admin status route. Apps Script source lives outside the repo; needs `APPS_SCRIPT_WEB_APP_URL` + `APPS_SCRIPT_HMAC_SECRET` Cloudflare secrets.
- Three deployment targets configured side by side: Netlify (serverless fn for approval), Cloudflare (Pages Function for registrations + Worker outbox — the intended production host per docs), Firebase Hosting configs; plus local Express `server.ts` mimicking approval/JARVIS endpoints. Cleanup is desirable.
- Tests exist for room websockets, registration notifications, squad approval.
- Supabase available in workspace but unused; app runs entirely on Firebase.

## Open questions & assumptions

- Email verification gap: registration requires a verified email but sign-up never sends a verification email — likely blocks new users. Fix pending user approval.
- Add sound mute/unmute UI toggle (proposed, awaiting permission).
- Gmail pipeline unverifiable until external Apps Script deployment + secrets are configured.
- Stale doc references an old Resend-based registration flow that no longer exists; rollback path needs updating.
- Confirm whether to consolidate email pipelines and prune Netlify/Firebase deployment configs in favor of Cloudflare.
- User requires explicit permission before any edit/commit/push/publish — read-only inspection completed; awaiting directives.