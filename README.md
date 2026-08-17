# Kijani Loop

Kijani Loop is an Android-first circular-economy service for household pickup requests, collector operations, verified collection evidence, rewards, recycler price discovery, and settlement readiness. The app uses plain-language labels with compact Swahili assistance and is designed for one-handed use in low-connectivity contexts.

## What is included

The repository contains an Expo SDK 54 mobile and web client, an Express/tRPC backend, a Drizzle/MySQL data layer, phone verification, role-aware access controls, collector route planning, collection-proof uploads, and a settlement ledger with guarded M-Pesa STK and B2C adapters. Signed-out users can explore the local preview state; authenticated users see server-backed pickup activity and reward history.

| Area | Primary routes or modules |
| --- | --- |
| Household experience | Home, Activity, Request pickup, Pickup detail, Rewards |
| Circular marketplace | Marketplace price cards and recycler enquiry feedback |
| Collector operations | Routes, route optimization, pickup status updates, collection verification |
| Governance and finance | Dispatcher, settlement ledger, payout readiness, M-Pesa callbacks |
| Account and access | Phone verification, role selection, profile and USSD fallback guidance |

## Requirements

Use Node.js 22 or newer and pnpm 9.12 or newer. A database and server environment are only required for authenticated and server-backed flows; the signed-out preview can be exported as a static web application.

## Quick start

```bash
pnpm install --frozen-lockfile
cp .env.example .env
pnpm dev
```

The development command starts the API server and the Expo web client together. The web client uses port `8081` by default, while the API server uses the port configured by the backend runtime. If you only need the client, run `pnpm dev:metro`.

For a static web export, run:

```bash
pnpm export:web
```

The generated `dist/` directory is ignored by Git and can be served by a static host. For a native development client, use `pnpm android` or `pnpm ios` after installing the relevant platform tooling.

## Verification commands

The repository exposes a single verification command for handoff:

```bash
pnpm verify
```

This runs TypeScript checking, Expo linting, Vitest, and the server bundle build. Individual commands are also available as `pnpm check`, `pnpm lint`, `pnpm test`, and `pnpm build`.

## Environment configuration

Start from `.env.example`. Core server-backed flows require `DATABASE_URL` and `JWT_SECRET`. Phone verification requires the Manus OAuth/runtime values and, for production SMS delivery, Africa's Talking credentials. Maps require a restricted Google Maps key in production native binaries. M-Pesa is optional and remains unavailable until its server-side credentials and a publicly reachable callback base URL are configured.

> **Security boundary:** never put database credentials, M-Pesa secrets, security credentials, or provider API keys in `EXPO_PUBLIC_*` variables. Those variables are bundled into the client.

After configuring a database, generate and apply schema migrations with:

```bash
pnpm db:push
```

Run that command only in an environment where the database connection is configured and the migration should be applied.

## Core collection flow

A household signs in, submits a pickup request with an address, material type, estimated weight, and time window, then follows the request from Activity or Home. An assigned collector can move the request to `en_route`. The **Verify collection** screen requires both a proof photo and a positive measured weight before it calls the server verification procedure. The backend stores the evidence, recalculates the verified value and reward points, records the audit event, and marks the pickup eligible for settlement review.

## Data and integration notes

The client uses tRPC for typed server calls and React Query for request state. The backend enforces role checks for collector, county officer, administrator, citizen, and recycler workspaces. Proof images are uploaded through the server storage boundary rather than directly exposing provider credentials. M-Pesa callback handlers update the settlement ledger and the UI exposes only non-sensitive readiness information.

The route planner is intentionally transparent: it applies collector capacity and route-time constraints and returns deferred stops when the constraints cannot include every assigned pickup. This keeps operational decisions understandable while leaving room for a future GIS or optimization provider.

## Repository map

| Path | Responsibility |
| --- | --- |
| `app/` | Expo Router screens and user journeys |
| `components/` | Shared Kijani Loop UI and map components |
| `lib/` | Client providers, local preview state, and tRPC client |
| `server/` | tRPC procedures, database helpers, storage, callbacks, and integrations |
| `drizzle/` | MySQL schema, relations, and migrations |
| `tests/` | Auth, circular-model, verification, payout, and credential-readiness tests |
| `docs/` | External integration source notes |
