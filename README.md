# ClauseDrop

**Claude writes the proposal. ClauseDrop gets it signed.**

ClauseDrop is a web app for freelancers and agencies. It stores **client proposals** (also called a
scope of work, or SOW), lets you edit them, shares them with your client through a link, and records the
client's **electronic signature**.

ClauseDrop contains **no AI of its own**. You connect **your own Claude** to it, and Claude does the writing.
ClauseDrop handles the database, the editor, the client page and the signature.

**🌐 Live app: https://clausedrop.vercel.app** · **📦 Code: https://github.com/ayush-244/clausedrop**

![Dashboard](docs/images/dashboard.png)

---

## Contents

1. [Key ideas, in plain words](#1-key-ideas-in-plain-words)
2. [Try the live demo (no install)](#2-try-the-live-demo-no-install)
3. [Connect Claude to ClauseDrop](#3-connect-claude-to-clausedrop)
4. [The full demo, step by step](#4-the-full-demo-step-by-step)
5. [How it works](#5-how-it-works)
6. [The 4 MCP tools](#6-the-4-mcp-tools)
7. [How prices are calculated](#7-how-prices-are-calculated)
8. [Run it on your own computer](#8-run-it-on-your-own-computer)
9. [Run the automated tests](#9-run-the-automated-tests)
10. [Deploy your own copy](#10-deploy-your-own-copy)
11. [Project structure](#11-project-structure)
12. [Troubleshooting](#12-troubleshooting)
13. [What is intentionally not included](#13-what-is-intentionally-not-included)

---

## 1. Key ideas, in plain words

| Term | What it means here |
|---|---|
| **Proposal / SOW** | A document that tells a client *what* you will deliver, *how many hours* it takes, *what it costs*, and *when they pay*. |
| **Deliverable** | One line item in a proposal, priced as `hours × hourly rate`. |
| **Milestone** | One payment in the schedule, such as "40% on signature". |
| **MCP** | *Model Context Protocol*, a standard way for AI assistants like Claude to use outside tools. ClauseDrop gives Claude 4 tools, such as `create_proposal`. |
| **Remote MCP server** | An MCP server reached over the internet. ClauseDrop's lives at `/api/mcp`. |
| **API key** | A password that lets Claude talk to *your* ClauseDrop account. The demo key is `cd_live_volopay_demo_2026`. |
| **Slug** | The short code at the end of a client link, e.g. `northstar-revops-q1` in `/p/northstar-revops-q1`. |

**The whole idea in one line:**

```
You ask Claude  →  Claude saves a draft in ClauseDrop  →  you check & publish it
→  the client opens a link and signs  →  the price is locked  →  Claude can report on it
```

---

## 2. Try the live demo (no install)

| What | Where |
|---|---|
| App | https://clausedrop.vercel.app |
| Login | **Email:** `demo@clausedrop.io` · **Password:** `DemoPass123!` (or click **Use demo**) |
| MCP URL for Claude | `https://clausedrop.vercel.app/api/mcp?apiKey=cd_live_volopay_demo_2026` |
| A proposal ready to sign | https://clausedrop.vercel.app/p/northstar-revops-q1 |
| A proposal already signed | https://clausedrop.vercel.app/p/veloce-finops-audit |

The demo comes with two sample proposals:

- **Veloce Retail Group:** "Cloud Infrastructure & FinOps Audit", **$14,500.00**, already **Approved** and signed.
- **Northstar Logistics:** "Q1 RevOps & Data Pipeline Architecture", **$8,200.00**, **Sent** and waiting for a signature.

---

## 3. Connect Claude to ClauseDrop

Pick **one** of the options below. Each one gives Claude the same 4 tools.

### Option A: Claude.ai in the browser (free accounts work)

1. Sign in at https://claude.ai with a **personal** account.
2. Go to **Settings → Connectors**, then **Add custom connector**.
3. Enter **Name:** `ClauseDrop` and this **URL**:
   ```
   https://clausedrop.vercel.app/api/mcp?apiKey=cd_live_volopay_demo_2026
   ```
   Leave the advanced/OAuth fields empty. The key is already in the URL.
4. Click **Add**. In a **new chat**, open the tools menu (the **+** / sliders icon) and make sure **ClauseDrop** is switched on.

> ⚠️ **"Add custom connector" is greyed out?** You are probably signed in with a work or school
> organization account. In those, usually only admins can add connectors. Use a personal account,
> or one of the options below.
>
> ℹ️ Free plans usually allow **one** custom connector, so remove an old one if needed.

### Option B: Claude Desktop

1. Install [Node.js](https://nodejs.org) (version 18 or newer).
2. In Claude Desktop, go to **Settings → Developer → Edit Config**, and paste:
   ```json
   {
     "mcpServers": {
       "clausedrop": {
         "command": "npx",
         "args": ["-y", "mcp-remote", "https://clausedrop.vercel.app/api/mcp?apiKey=cd_live_volopay_demo_2026", "--transport", "http-only"]
       }
     }
   }
   ```
3. Fully quit Claude Desktop and open it again.

### Option C: Claude Code (terminal)

```bash
claude mcp add --transport http clausedrop "https://clausedrop.vercel.app/api/mcp?apiKey=cd_live_volopay_demo_2026"
```

### Check that the server is up

On the dashboard, click **Test live MCP**. A green line like
`Live: clausedrop v1.0.0 · protocol 2025-06-18 · 4 tools` means the server is working.
The **Setup guide** button shows all of the snippets above, ready to copy.

![MCP setup guide](docs/images/mcp-setup.png)

---

## 4. The full demo, step by step

### Step 1: Ask Claude to write a proposal

Paste this into Claude:

> Use ClauseDrop to draft a proposal for Acme Health (cto@acmehealth.example): a 6-week rebuild of their patient intake portal. Include discovery, UX design, build, and QA/launch deliverables with realistic hours at $165/hr, 8% tax, a $750 launch discount, and a 40/40/20 payment schedule. Then give me the dashboard edit link and the client link.

When Claude asks for permission to use the tool, click **Allow**. Claude calls `create_proposal` and
replies with two links. The proposal is saved as a **Draft**.

### Step 2: Review and edit it as the founder

Log in, open the draft, and try changing some hours or a rate. The **Live total** on the right updates
as you type. If the payment schedule no longer matches the total, click **Balance to total**.
When you're happy, click **Publish / Mark Sent**.

![Editor](docs/images/editor.png)

### Step 3: Open it as the client

Click **Copy public client link** and open the link in a **private / incognito window**, so you're
logged out. The client sees a clean proposal with no login needed. Every visit is counted.
**Print / Save PDF** produces a printable version.

![Client portal](docs/images/client-portal.png)

### Step 4: The client asks for changes

On the client page, choose **Request changes** and write something like
*"Can we move QA to phase 2 and get under $30k?"*. The status becomes **Changes requested**,
and the note appears in your editor.

### Step 5: Claude reads the feedback and updates the proposal

Ask Claude:

> Check my Acme Health proposal in ClauseDrop. Did the client view it or ask for changes? Update it based on their feedback and re-publish it.

Claude calls `get_proposal_analytics`, which returns the views, the client's note and the current
prices. It then calls `update_proposal`, which applies the changes and sets the status back to **Sent**.

### Step 6: The client signs

On the client page, choose **Approve & sign**, type a name and job title, tick the consent box, and
click **Approve & sign**. A receipt appears with a timestamp and a receipt ID like `CD-20261211-FR4X9E`.

![Sign form](docs/images/sign-form.png)
![Signed receipt](docs/images/signed.png)

### Step 7: The price is now locked

The editor shows **Approved & Locked**, and every field is read-only. If you ask Claude
*"Add a $500 discount to the Acme Health proposal"*, it gets a `PROPOSAL_LOCKED (403)` error and
explains that the proposal is signed.

![Locked](docs/images/locked.png)

---

## 5. How it works

```
 ┌───────────────┐  MCP over HTTPS   ┌──────────────── ClauseDrop (Next.js on Vercel) ─────────────────┐
 │    Claude     │ ────────────────▶ │  /api/mcp       4 tools, API-key auth                            │
 │(your account) │ ◀──────────────── │  /dashboard     founder editor (login required)                  │
 └───────────────┘                   │  /p/[slug]      public client page: view, sign, request changes  │
                                     │  lib/proposals  one shared set of business rules for all of these │
                                     └─────────────────────────────┬──────────────────────────────────────┘
                                                                   │ Prisma ORM
                                                            ┌──────▼──────┐
                                                            │ PostgreSQL  │  (Neon)
                                                            └─────────────┘
```

**Proposal lifecycle:**

```
DRAFT ──Publish──▶ SENT ──client requests changes──▶ CHANGES_REQUESTED ──Claude/you re-publish──▶ SENT
                     │                                        │
                     └──────────── client signs ──────────────┴──▶ APPROVED  (locked forever)
```

### Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 15 (App Router) + TypeScript |
| Styling | Tailwind CSS v4 + Lucide icons |
| Database | PostgreSQL on Neon, via Prisma 6 |
| MCP | Official `@modelcontextprotocol/sdk` (Streamable HTTP transport) |
| Validation | Zod |
| Auth | `bcryptjs` password hashes + signed JWT in an HttpOnly cookie (`jose`) |
| Hosting | Vercel |

---

## 6. The 4 MCP tools

| Tool | What Claude uses it for |
|---|---|
| `create_proposal` | Save a new **Draft** with deliverables, tax %, discount and payment schedule. Returns the proposal ID, the slug, the dashboard edit link and the client link. |
| `list_proposals` | List all proposals with status, client, total, view count and links. Can filter by status. |
| `update_proposal` | Change any part of a proposal that isn't signed yet. Sending `deliverables` or `milestones` **replaces** the existing list. Sending `status: "SENT"` publishes it. **Rejected once the proposal is Approved.** |
| `get_proposal_analytics` | Status, view count, last viewed time, signature receipt, client change requests, recent activity, and the current prices. |

**Authentication:** send the API key as `Authorization: Bearer <key>` or as `?apiKey=<key>` in the
URL. A missing or wrong key gets **HTTP 401**. The database stores only a SHA-256 hash of the key,
never the key itself.

**Technical notes:** the endpoint runs on the Node.js runtime (`runtime = 'nodejs'`, `dynamic = 'force-dynamic'`).
It is *stateless*: every request gets its own fresh server. That is what makes it reliable on
serverless hosting like Vercel.

---

## 7. How prices are calculated

All money is in **US dollars**, stored as exact decimals (`Decimal(12,2)`). The app never uses
floating-point numbers for money.

```
line total   = hours × rate                         (rounded to the cent)
subtotal     = sum of all line totals
discount     = flat $ amount, taken off BEFORE tax
tax          = (subtotal − discount) × tax %        (rounded to the cent)
grand total  = subtotal − discount + tax
```

**Worked example (the Acme Health proposal):**

| | |
|---|---|
| 24 + 40 + 96 + 28 = 188 hours × $165 | $31,020.00 |
| Launch discount | − $750.00 |
| Tax 8% of $30,270.00 | + $2,421.60 |
| **Grand total** | **$32,691.60** |

Payment schedule 40/40/20: **$13,076.64 + $13,076.64 + $6,538.32 = $32,691.60**. The last milestone
picks up any leftover cents, so the schedule always adds up exactly.

The server always recalculates totals. Totals shown in the browser while you type are only a preview.

**Safety rules:**
- Once a proposal is **Approved**, every edit is rejected, from the dashboard (HTTP 403) and from Claude (`PROPOSAL_LOCKED`).
- If two people click "Approve & sign" at the same moment, exactly **one** signature is accepted (this is tested).
- Opening your own client link while logged in does **not** count as a client view.

---

## 8. Run it on your own computer

### What you need

- [Node.js](https://nodejs.org) **20 or newer**. Check with `node -v`.
- [Git](https://git-scm.com)
- A PostgreSQL database. The easiest is a free [Neon](https://neon.tech) project. Docker works too (see below).

### Steps

```bash
# 1. Get the code
git clone https://github.com/ayush-244/clausedrop.git
cd clausedrop

# 2. Install packages
npm install

# 3. Create your settings file
cp .env.example .env
```

Open `.env` and fill in:

| Variable | Where to get it |
|---|---|
| `DATABASE_URL` | Neon dashboard → **Connect** → *pooled* connection string |
| `DIRECT_URL` | Same screen, with **connection pooling switched off** |
| `AUTH_SECRET` | Any long random text. You can generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

> **Using Docker instead of Neon?** Run
> `docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:17` and set **both** URLs to
> `postgresql://postgres:postgres@localhost:5432/postgres`.

```bash
# 4. Create the database tables
npm run db:push

# 5. Add the demo user, API key and two sample proposals
npm run db:seed

# 6. Start the app
npm run dev
```

Open **http://localhost:3000** and log in with `demo@clausedrop.io` / `DemoPass123!`.

### All npm scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the app in development mode |
| `npm run build` | Build for production (`prisma generate` + `next build`; never touches the data) |
| `npm start` | Run the production build |
| `npm run lint` | Check code style |
| `npm run typecheck` | Check TypeScript types |
| `npm run db:push` | Create or update the database tables |
| `npm run db:seed` | Add the demo data. Safe to run again: it resets the two sample proposals and leaves the rest alone |
| `npm run db:reset` | **Deletes every proposal** of the demo user, then re-seeds. Use it for a clean demo |
| `npm run test:e2e` | Run the automated acceptance tests against a running app |

---

## 9. Run the automated tests

The tests talk to a **running** app over real HTTP, using the official MCP client, and check the
database directly. Start the app first, then:

```bash
npm run test:e2e                                          # tests http://localhost:3000
node scripts/mcp-smoke.mjs http://localhost:3000          # quick MCP check
```

To test the live site instead, set `BASE_URL=https://clausedrop.vercel.app`, and set `DATABASE_URL`
to the production database. The tests create their own proposals (client name `E2E Test Client`) and
delete them at the end, so the demo data is never touched.

| # | What is tested |
|---|---|
| 1 | Demo login works and sets a secure cookie. A wrong password fails. A wrong or missing MCP key gets **401**. |
| 2 | MCP `initialize` → `tools/list` (4 tools) → `create_proposal` saves exact amounts, e.g. 12.5 h × $133.33 = **$1,666.63**. |
| 3 | Editing and publishing a Claude-made draft in the dashboard is saved to the database. |
| 4 | The client page opens without login and increments the view count. Unknown links get **404**. |
| 5 | Signing saves the receipt and the time and sets **Approved**. A second signature, or any edit after that, gets **403**. |
| 6 | A change request sets **Changes requested**. Claude reads it through analytics and re-publishes through `update_proposal`. |

**Status:** 11/11 tests passing, both locally and against production.

---

## 10. Deploy your own copy

1. **Database:** create a Neon project, run `npm run db:push` and then `npm run db:seed` with your Neon URLs in `.env`.
2. **Vercel:** import the repo at [vercel.com/new](https://vercel.com/new), or run `npx vercel` in this folder.
3. Under **Project → Settings → Environment Variables**, add `DATABASE_URL`, `DIRECT_URL` and `AUTH_SECRET`.
   Optionally add `APP_URL`, your public address, which is used in the links Claude receives.
4. Deploy, then check it:
   ```bash
   node scripts/mcp-smoke.mjs https://<your-app>.vercel.app
   ```

---

## 11. Project structure

```
prisma/
  schema.prisma              Database tables
  seed.ts                    Demo data (npm run db:seed / db:reset)
src/
  app/
    api/mcp/route.ts         The Remote MCP endpoint Claude connects to
    api/auth/                Login / logout
    api/proposals/[id]/      Dashboard save & publish (needs login)
    api/p/[slug]/sign/       Client signature (public)
    api/p/[slug]/revision/   Client change request (public)
    dashboard/               Dashboard, MCP setup card, proposal editor
    p/[slug]/                Public client page (print-friendly)
    login/                   Login page
  lib/
    proposals.ts             ★ Business rules shared by MCP, dashboard and client page
    mcp/server.ts            ★ The 4 MCP tools
    money.ts                 Exact decimal price math
    validation.ts            Input rules (Zod)
    auth.ts, session.ts      Passwords, cookies, API keys
  middleware.ts              Redirects logged-out users away from /dashboard
tests/e2e.test.ts            Acceptance tests (6 scenarios)
scripts/mcp-smoke.mjs        Quick MCP health check
docs/images/                 Screenshots used in this README
```

Files marked ★ are the best place to start reading the code.

---

## 12. Troubleshooting

| Problem | Fix |
|---|---|
| "Add custom connector" is greyed out on Claude.ai | You're on a work or school organization account. Use a personal account, Claude Desktop, or Claude Code (see [section 3](#3-connect-claude-to-clausedrop)). |
| Claude doesn't use the ClauseDrop tools | Make sure ClauseDrop is switched on in that chat's tools menu, start a new chat, or say "use the ClauseDrop tools". |
| MCP returns **401** | The API key in the URL is wrong or missing. Copy the URL again from the dashboard. |
| Editing a proposal fails with **403** | It has been signed (Approved). Signed proposals are locked on purpose. |
| A client can't sign | The proposal is still a **Draft**. Click **Publish / Mark Sent** first. |
| `npm run build` on Windows fails with `EPERM … query_engine-windows.dll.node` | A running `npm run dev` or `npm start` is locking a Prisma file. Stop it and build again. |
| The demo data is messy after testing | Run `npm run db:reset` with the right `DATABASE_URL`. |

---

## 13. What is intentionally not included

This is a focused 24-hour MVP. It intentionally leaves out: sign-up for new users, API key rotation,
currencies other than USD, rate limiting, sending emails, and server-generated PDFs (the client page's
print layout covers "Save as PDF").

The demo API key is public on purpose, so reviewers can connect Claude quickly.
