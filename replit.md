# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

## Galpão 27 Features

### Ponto Eletrônico (QR Time Clock)
- Tables: `company_config` (global TOTP secret + location), `time_records`
- Schema: `lib/db/src/schema/ponto.ts`
- Routes: `artifacts/api-server/src/routes/ponto.ts`
- Frontend: `artifacts/galpao27/src/pages/ponto.tsx`
- Anti-fraud: HMAC-SHA256 rotating token (30s window, ±1 window tolerance), optional geolocation radius
- Flow: QR always available (no manager needed) → employees scan → punch recorded
- Token derived from global `company_config.totp_secret` — no session opening required
- Location is optional config (master sets via GPS button) — records fora_do_local / sem_localizacao
- Endpoints: GET /api/ponto/qr, GET /api/ponto/config, PUT /api/ponto/config, POST /api/ponto/clock, GET /api/ponto/my-records, GET /api/ponto/admin

### Web Push Notifications
- VAPID keys stored as env vars: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_EMAIL
- Table: `push_subscriptions`
- Service worker: `artifacts/galpao27/public/sw.js`
- Push sender: `artifacts/api-server/src/lib/push.ts`
