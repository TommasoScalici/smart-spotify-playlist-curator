# Smart Spotify Playlist Curator v2 — Developer & Architecture Guide

> **Version**: v2.0.0 (Personal Sonic Console)  
> **Context**: Senior Fullstack Monorepo (React 19 + Firebase Gen 2 + Node 24 ESM)

This document is the source of truth for contributors (Human & AI) working on `smart-spotify-playlist-curator`.

---

## Core Philosophy

1. **Personal Sonic Console (YAGNI)**: Built for private Personal Tier Spotify usage (max 5 allowlisted users). No SaaS billing, no background cron schedulers, no multi-provider auth bloat.
2. **Human-in-the-Loop Curation**: Every destructive or AI-driven playlist mutation goes through **Pre-Flight Simulate → Review → Apply** (or explicit 1-click **Quick Cleanup**).
3. **SOLID, DRY & Contract-First**: Pure domain logic separated from I/O, single-source-of-truth Zod v4 schemas in `packages/shared`, zero `any`.

---

## Technology Stack (Strict)

| Layer            | Technology               | Version / Config                                                                                |
| :--------------- | :----------------------- | :---------------------------------------------------------------------------------------------- |
| **Runtime**      | Node.js                  | `v24` (Native ESM)                                                                              |
| **Language**     | TypeScript               | `v6` (`strict: true`, Composite Projects)                                                       |
| **Validation**   | Zod                      | `v4` (`z.email()`, `z.url()`, `z.iso.datetime()`, `z.toJSONSchema()`)                           |
| **FaaS Backend** | Firebase Cloud Functions | Gen 2, Region `us-central1`, `esbuild` single bundle (`apps/functions/dist/index.mjs`)          |
| **AI SDK**       | `@google/genai`          | `gemini-helium` / `gemini-4-neon` (`v1` Interactions), `gemini-decision-2` (`v1beta` Decisions) |
| **Frontend**     | React + Vite             | React `v19`, Vite `v8`, React Router `v7`                                                       |
| **Styling**      | Tailwind CSS             | `v4` (`tw-animate-css`, OKLCH tokens, Radix UI + `cmdk`)                                        |
| **State**        | TanStack Query           | `v5` + Firestore O(1) subscriptions                                                             |
| **Testing**      | Vitest                   | `v4` (`vitest.config.ts` with `test.projects`)                                                  |
| **Linting**      | ESLint                   | `v10` Flat Config (`eslint.config.mjs`) + `perfectionist` alphabetical sorting                  |
| **Versioning**   | Root `package.json`      | Single `"version"` injected as `__APP_VERSION__` (no `semantic-release`)                        |

---

## Architecture: The Monorepo

```text
/
├── packages/shared/       # Zod v4 schemas, buildCurationPrompt, URI/doc-ID utils
├── apps/functions/        # Firebase Gen 2 backend (build.mjs -> dist/index.mjs)
│   ├── src/ai/            # GeminiCuratorService, GeminiDecisionVerifier, SmartTrackMatcher
│   ├── src/auth/          # authenticateWithSpotify (PKCE + allowlist + Custom Token)
│   ├── src/domain/        # Pure domain engine (TrackCleaner, SlotManager, LisReorderPlanner, DiffCalculator, HealthCalculator)
│   ├── src/infra/         # Env & Firebase Admin SDK
│   ├── src/orchestrator/  # CurationOrchestrator
│   ├── src/repositories/  # O(1) Firestore repositories
│   ├── src/rpc/           # createCallable wrapper & RPC handlers
│   └── src/spotify/       # Native fetch SpotifyHttpClient & SpotifyClient (2026 /items)
└── apps/web/              # Sonic Console SPA
    └── src/
        ├── app/           # AppProviders, ThemeProvider
        ├── design/        # OKLCH tokens, useCoverTint, Radix UI primitives
        ├── features/      # auth, console, overview, studio, preflight, history
        └── lib/           # firebase.ts, rpc-client.ts, firestore-client.ts, utils.ts
```

---

## Coding Standards & Critical Rules

1. **Zero `any` Policy**: `@typescript-eslint/no-explicit-any` is an error across the repo. Use `unknown` + Zod parsing or type narrowing.
2. **Zod v4 as Single Source of Truth**: All shared contracts and inferred types live in `packages/shared/src/schemas/`.
3. **Pure Prompt & URI Helpers**: Reuse `buildCurationPrompt()`, `normalizeSpotifyUri()`, `getPlaylistDocId()`, `getTrackDocId()`, and `toSpotifyOpenUrl()` from `@smart-spotify-curator/shared` — never duplicate them in FE or BE.
4. **Spotify 2026 Personal Tier Compliance**:
   - Never call Spotify APIs from the frontend.
   - Use `/playlists/{id}/items` (`GET/POST/PUT/DELETE`), never legacy `/tracks`.
   - Clamp `GET /search` `limit <= 10`.
   - Keep `SpotifyHttpClient` rate limiting & `Retry-After` handling intact.
5. **Auth & Firestore Security**:
   - Every user lives under `users/spotify_{spotifyId}` with custom claim `{ allowed: true }`.
   - `secrets/*`, `meta/trackAges`, `curationPlans/*`, and `runs/*` writes are server-only.
   - Client playlist writes must preserve server-managed/immutable fields (`id`, `createdAt`, `lastCuratedAt`, `curationLockTimestamp`).
   - Any changes to `firestore.rules` MUST be authored via the `firestore-rules-author` subagent.
6. **Frontend React 19 & ESLint Rules**:
   - Never call `setState` synchronously inside `useEffect` (`react-hooks/set-state-in-effect`); use keyed subscription state.
   - Keep hooks in `.ts` files separate from `.tsx` component exports (`react-refresh/only-export-components`).
   - Never use `innerHTML` or `DOMParser`; use `decodeHtmlEntities()` in `apps/web/src/lib/utils.ts`.
7. **Git & CI**:
   - `main` is protected via GitHub Ruleset (`Protect main`); work on feature/refactor branches and open PRs.
   - Never commit `.env`, `service-account.json`, or secrets.
