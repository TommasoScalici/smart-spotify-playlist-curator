# Smart Spotify Playlist Curator — Personal Sonic Console

> **Version**: v2.0.0 | **License**: MIT  
> **Stack**: React 19 · Vite 8 · Tailwind CSS v4 (OKLCH) · Node 24 ESM · TypeScript 6 · Zod v4 · Firebase Gen 2 · Gemini Helium / 4 Neon / Decision 2

A **Personal Sonic Console** for curating, cleaning, and refreshing Spotify playlists with surgical precision. Engineered specifically for **Spotify Web API 2026 (Personal Tier)** constraints and powered by **Google Gemini** with human-in-the-loop **Pre-Flight Simulate → Review → Apply** workflows.

---

## Key Features

### Single-Click Spotify PKCE Auth & Personal Allowlist

- **Zero-Friction Sign-In**: Single-click OAuth 2.0 **PKCE** flow (`S256` + strict one-time CSRF state check) that mints a Firebase Custom Token (`{ allowed: true, spotifyId }`) under `users/spotify_{spotifyId}`.
- **Personal Tier Gate**: Server-side allowlist via `ALLOWED_SPOTIFY_IDS` (up to 5 Personal Tier users) enforced in both Cloud Functions and `firestore.rules`.
- **Zero Secrets in Client**: All Spotify tokens (`accessToken`, `refreshToken`) live exclusively in `users/spotify_{id}/secrets/spotify` (100% server-only).

### Native Spotify Web API 2026 Engine

- **Zero Legacy SDK**: Replaces `@spotify/web-api-ts-sdk` with a native Node 24 `fetch` client (`SpotifyHttpClient` + `SpotifyClient`) using `/playlists/{id}/items`, `search` clamped to `limit <= 10`, token-bucket rate limiting, `429 Retry-After` handling, and automatic token refresh.
- **Dual Explicit Reorder Modes**:
  - **Smart Diff (LIS)** _(Default)_: Computes the Longest Increasing Subsequence ($O(N \log N)$) to execute minimal `PUT /items` moves while preserving Spotify `added_at` timestamps.
  - **Full Shuffle**: Atomic 100-item batch replacement with anti-adjacency artist dispersion and transparent Firestore `firstSeenAt` track-age tracking (`meta/trackAges`).
- **Quick Cleanup**: 1-click deterministic hygiene (duplicates, expired tracks, artist caps, local/episode filtering) without invoking AI.

### AI Curator 2.0 (`@google/genai`)

- **Dual Discovery Models**: `gemini-helium` (default) and `gemini-4-neon` (deep discovery with automatic fallback to `gemini-helium`) via `v1` Interactions API with native Zod v4 JSON Schemas (`z.toJSONSchema()`), `store: false`, and `thinking_level: 'low'`.
- **Gemini Decision 2 Verifier**: Uses `v1beta` Decisions API (`gemini-decision-2`, 0 output tokens) to verify borderline vibe and instrumental-only candidates.
- **Interactive Pre-Flight**: Inspect category breakdowns, AI `reasoning`, and Decision 2 confidence scores, open tracks in Spotify, and toggle **Exclude** (this run) or **Never Suggest** (permanent blacklist) before applying any change.

### 2027-Ready Sonic Console UI

- **Master-Detail Studio**: Collapsible sidebar, `⌘K` / `Ctrl+K` Command Palette, mobile Radix `Sheet` drawer, and adaptive cover-art ambient tinting.
- **OKLCH Design System**: Deep OLED Dark-first theme + crisp Light mode, _Plus Jakarta Sans_ + _JetBrains Mono_ (`tabular-nums`).
- **3 Focused Tabs**:
  1. **Overview & Health**: Live KPIs, 7-day expiry radar, top-artist cap distribution, real-time run progress, Quick Cleanup & Simulate CTA.
  2. **Curation Studio**: Editable Vibe Prompt + live shared prompt preview (`buildCurationPrompt`), Reference Artists + AI artist discovery, VIP Track Pinning, Reorder & Hygiene Rules, and Blacklist/90-day Cooldown Manager.
  3. **History & Diff**: Real-time Firestore run logs with expandable per-track Diff Viewer and AI reasoning.

---

## Tech Stack

| Layer              | Technology                     | Configuration                                                                |
| :----------------- | :----------------------------- | :--------------------------------------------------------------------------- |
| **Runtime**        | Node.js `v24`                  | Native ESM across all workspaces                                             |
| **Language**       | TypeScript `v6`                | Strict Mode (`no any`), Composite Projects                                   |
| **Validation**     | Zod `v4`                       | Shared SSOT schemas in `packages/shared`                                     |
| **Backend (FaaS)** | Firebase Cloud Functions Gen 2 | `us-central1`, `esbuild` single ESM bundle (`apps/functions/dist/index.mjs`) |
| **AI Engine**      | `@google/genai`                | `gemini-helium`, `gemini-4-neon` (`v1`), `gemini-decision-2` (`v1beta`)      |
| **Frontend**       | React `v19` + Vite `v8`        | TanStack Query `v5`, React Router `v7`, React Hook Form `v7`                 |
| **Styling**        | Tailwind CSS `v4`              | `tw-animate-css`, OKLCH tokens, Radix UI + `cmdk`                            |
| **Testing & Lint** | Vitest `v4` + ESLint `v10`     | Unified `vitest.config.ts` (`test.projects`), flat config + `perfectionist`  |

---

## Monorepo Structure

```text
/
├── packages/
│   └── shared/          # Zod v4 schemas, buildCurationPrompt, URI & doc-ID helpers
├── apps/
│   ├── functions/       # Firebase Cloud Functions Gen 2 (esbuild ESM bundle)
│   │   └── src/
│   │       ├── ai/          # GeminiCuratorService, GeminiDecisionVerifier, SmartTrackMatcher
│   │       ├── auth/        # authenticateWithSpotify (PKCE + allowlist + Custom Token)
│   │       ├── domain/      # Pure TrackCleaner, SlotManager, LisReorderPlanner, DiffCalculator, HealthCalculator
│   │       ├── infra/       # Env & Firebase Admin SDK setup
│   │       ├── orchestrator/# CurationOrchestrator (Simulate, Apply, Quick Cleanup, Overview)
│   │       ├── repositories/# Typed O(1) Firestore repositories
│   │       ├── rpc/         # createCallable wrapper & thin RPC endpoints
│   │       └── spotify/     # Native fetch SpotifyClient & SpotifyHttpClient
│   └── web/             # Sonic Console SPA (React 19 + Vite 8 + Tailwind v4)
│       └── src/
│           ├── app/         # AppProviders, ThemeProvider
│           ├── design/      # OKLCH tokens, useCoverTint, minimal Radix UI primitives
│           ├── features/    # auth, console, overview, studio, preflight, history
│           └── lib/         # Firebase client, typed rpcClient, Firestore O(1) client, pure utils
├── firestore.rules      # Hardened owner + allowed custom-claim rules
├── firestore.indexes.json
└── firebase.json
```

---

## Cloud Functions Endpoints (`us-central1`)

| Endpoint                  | Auth              | Description                                                                                       |
| :------------------------ | :---------------- | :------------------------------------------------------------------------------------------------ |
| `authenticateWithSpotify` | Public (`onCall`) | Exchanges PKCE code, checks `ALLOWED_SPOTIFY_IDS`, stores server-only tokens, mints Custom Token. |
| `getUserPlaylists`        | Allowed Owner     | Fetches the signed-in user's Spotify playlists.                                                   |
| `searchSpotify`           | Allowed Owner     | Server-side Spotify search (`limit <= 10`).                                                       |
| `getTrackDetails`         | Allowed Owner     | Fetches metadata for a Spotify track URI.                                                         |
| `getPlaylistOverview`     | Allowed Owner     | Computes live `PlaylistHealth` diagnostics.                                                       |
| `simulateCuration`        | Allowed Owner     | Runs dry-run curation + AI discovery + Decision 2 verification and saves a 24h `CurationPlan`.    |
| `applyCuration`           | Allowed Owner     | Applies an approved plan with per-track exclusions/bans and LIS/Atomic Batch writes.              |
| `quickCleanup`            | Allowed Owner     | Runs deterministic cleanup without AI.                                                            |
| `suggestReferenceArtists` | Allowed Owner     | Suggests complementary reference artists using Gemini.                                            |

---

## Local Setup & Deployment

### 1. Prerequisites

- **Node.js 24+** and **Firebase CLI** (`firebase-tools`)
- **Spotify Developer App**: configure Redirect URI `http://127.0.0.1:8000/callback` (and your production Hosting URL `/callback`)
- **GCP IAM (one-time)**: ensure the Cloud Functions runtime service account has `roles/iam.serviceAccountTokenCreator` (for `createCustomToken`) and access to Secret Manager secrets (`SPOTIFY_CLIENT_ID`, `GOOGLE_AI_API_KEY`, `ALLOWED_SPOTIFY_IDS`).

### 2. Install & Configure

```bash
npm install
cp .env.example .env
```

Populate `.env` with your `SPOTIFY_CLIENT_ID`, `SPOTIFY_REDIRECT_URI=http://127.0.0.1:8000/callback`, `ALLOWED_SPOTIFY_IDS`, `GOOGLE_AI_API_KEY`, and `VITE_FIREBASE_*` / `VITE_SPOTIFY_*` variables.

### 3. Commands

| Command                   | Description                                                                       |
| :------------------------ | :-------------------------------------------------------------------------------- |
| `npm run dev`             | Starts Sonic Console dev server at `http://127.0.0.1:8000`                        |
| `npm run type-check`      | Compiles `@smart-spotify-curator/shared` and runs `tsc -b`                        |
| `npm run lint`            | Runs ESLint 10 across all workspaces                                              |
| `npm run build`           | Builds `shared`, `apps/functions/dist/index.mjs` (`esbuild`), and `apps/web/dist` |
| `npm test`                | Runs Vitest 4 across all workspaces                                               |
| `npm run deploy-firebase` | Builds all workspaces and deploys Hosting, Functions, Rules, and Indexes          |

---

## License

MIT — see [LICENSE](LICENSE).
