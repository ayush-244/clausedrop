# ClauseDrop — 24h MVP task log

Demo loop: **Claude MCP → Dashboard edit → Public client portal → Client sign-off → Claude analytics**

## Phase 1 — Foundation & database ✅
- [x] Next.js 15 (App Router, TS, Tailwind v4, Lucide) scaffold
- [x] Prisma 6 schema: `User`, `ApiKey`, `Proposal`, `Deliverable`, `Milestone`, `AuditEvent`, `ClientRevision` (USD `Decimal(12,2)`)
- [x] `DATABASE_URL` + `DIRECT_URL` in `.env.example`
- [x] Idempotent `npm run db:seed` (demo user, hashed API key, Veloce APPROVED $14,500.00, Northstar SENT $8,200.00)
- [x] Verified: `prisma db push` + seed run twice → identical state

## Phase 2 — Remote MCP server ✅
- [x] `/api/mcp` pinned to `runtime = 'nodejs'`, `dynamic = 'force-dynamic'`
- [x] Official SDK `WebStandardStreamableHTTPServerTransport`, stateless (serverless-safe), JSON responses
- [x] Auth via `Authorization: Bearer` or `?apiKey=` (SHA-256 lookup) → `401` JSON-RPC error otherwise
- [x] Tools (Zod-validated): `create_proposal`, `list_proposals`, `update_proposal`, `get_proposal_analytics`
- [x] Verified with the official SDK client (`scripts/mcp-smoke.mjs`): initialize → tools/list → create_proposal

## Phase 3 — Dashboard & human-in-the-loop editor ✅
- [x] `/login` (bcrypt + HttpOnly HS256 JWT cookie), middleware-gated `/dashboard`
- [x] KPIs: total pipeline, approved revenue, pending sign-off, drafts
- [x] MCP setup card + modal: live URL, Claude Desktop `mcp-remote` config, sample prompt, **Test live MCP** (real initialize + tools/list)
- [x] Editor: client details, summary, terms, tax %, discount $, deliverables (live totals), milestones (balance-to-total)
- [x] Publish / Mark Sent, Copy public link, activity audit log, "Approved & Locked" banner
- [x] Verified in a real browser (headless Edge): edit Claude-created draft → live total → publish

## Phase 4 — Public client portal & sign-off ✅
- [x] `/p/[slug]` unauthenticated; increments `viewCount` / `lastViewedAt` (owner previews excluded; sign/revise update the UI client-side, so no phantom views)
- [x] Print-friendly layout + "Print / Save PDF" (print-only signature lines when unsigned)
- [x] Approve & sign: name + title + consent → `$transaction` with conditional update (race-safe), `receiptId`, `ipHash`, `signedAt`
- [x] Request revision → `ClientRevision` + `CHANGES_REQUESTED`
- [x] Immutability: dashboard `PATCH` → `403 PROPOSAL_LOCKED`; MCP `update_proposal` → tool error `PROPOSAL_LOCKED (403)`

## Phase 5 — Acceptance suite ✅ (11 tests / 6 scenarios, all passing)
- [x] 1. Demo login + invalid MCP key `401` (header, query, missing)
- [x] 2. MCP initialize + tools/list + create_proposal with exact Decimal totals in PostgreSQL
- [x] 3. Dashboard edit + publish persisted
- [x] 4. Public portal unauthenticated + `viewCount` increment
- [x] 5. Sign-off receipt, `APPROVED`, concurrent double-sign → one `200` + one `403`, post-approval edits `403`
- [x] 6. Revision → `CHANGES_REQUESTED` → MCP `get_proposal_analytics` + `update_proposal` re-publish

## Phase 6 — Live deployment & production verification ✅
- [x] `npm run lint`, `npx tsc --noEmit`, `npm run build` — zero errors, zero warnings
- [x] Production build (`next start`) passes the full e2e suite + browser walkthrough with zero console errors
- [x] Neon database provisioned (aws-us-east-1, claimable project), schema pushed, production seeded (idempotent re-run verified)
- [x] Deployed to Vercel (iad1) → https://clausedrop.vercel.app, env vars stored as project production secrets
- [x] Live checks: `GET /p/northstar-revops-q1` → 200 ($8,200.00), live MCP `tools/list` smoke test, MCP 401 on bad key, e2e suite 11/11 against prod, browser walkthrough with zero console errors
- [x] README updated with verified live URL

### Fixed during production verification
- Vercel strips the `RSC` header before middleware, so the post-sign `router.refresh()` counted as a client view in prod only. Fix: the portal never refreshes itself; sign/revise results render client-side from the API response.
- `navigator.clipboard.writeText` could stay pending on HTTPS after an awaited fetch and block the publish confirmation. Fix: time-boxed, non-blocking copy; editor stays mounted across `router.refresh()`.

## Deliberately out of scope (24h MVP)
Key rotation, multi-user signup, multi-currency, rate limiting, email delivery, PDF generation server-side.
