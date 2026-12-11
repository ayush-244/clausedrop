/**
 * ClauseDrop acceptance suite — 6 core demo-loop scenarios, run against a live server.
 *   BASE_URL=http://localhost:3000 npm run test:e2e
 * Uses real HTTP (incl. the official MCP SDK client) plus direct PostgreSQL assertions.
 * Creates its own proposals (tagged "E2E Test Client") and deletes them afterwards,
 * so the seeded demo data is never consumed.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  API_KEY,
  BASE_URL,
  callTool,
  cleanupE2E,
  json,
  login,
  mcpClient,
  prisma,
  sampleProposal,
} from "./helpers";

type Created = { proposalId: string; slug: string; publicClientUrl: string; dashboardEditUrl: string };

let mcp: Client;
let cookie: string;

before(async () => {
  await cleanupE2E();
  mcp = await mcpClient();
  cookie = (await login()).cookie;
});

after(async () => {
  await mcp?.close();
  await cleanupE2E();
  await prisma.$disconnect();
});

async function createViaMcp(title: string) {
  const r = await callTool<Created>(mcp, "create_proposal", sampleProposal(title));
  assert.equal(r.isError, false, r.text);
  return r.data;
}

async function publish(id: string) {
  const res = await json("PATCH", `/api/proposals/${id}`, { status: "SENT" }, cookie);
  assert.equal(res.status, 200);
}

// ---------------------------------------------------------------------------
describe("1. Demo login & MCP API key rejection", () => {
  test("demo user can log in and gets an HttpOnly session cookie", async () => {
    const { res, setCookie, cookie: c } = await login();
    assert.equal(res.status, 200);
    assert.match(setCookie, /cd_session=/);
    assert.match(setCookie, /HttpOnly/i);
    const dash = await fetch(`${BASE_URL}/dashboard`, { headers: { Cookie: c }, redirect: "manual" });
    assert.equal(dash.status, 200);
  });

  test("wrong password is rejected and dashboard redirects when signed out", async () => {
    const { res } = await login("demo@clausedrop.io", "nope");
    assert.equal(res.status, 401);
    const dash = await fetch(`${BASE_URL}/dashboard`, { redirect: "manual" });
    assert.equal(dash.status, 307);
    assert.match(dash.headers.get("location") ?? "", /\/login/);
  });

  test("MCP rejects missing / invalid API keys with 401", async () => {
    const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    const headers = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
    for (const [url, extra] of [
      [`${BASE_URL}/api/mcp`, {}],
      [`${BASE_URL}/api/mcp`, { Authorization: "Bearer cd_live_not_a_real_key" }],
      [`${BASE_URL}/api/mcp?apiKey=cd_live_not_a_real_key`, {}],
    ] as const) {
      const res = await fetch(url, { method: "POST", headers: { ...headers, ...extra }, body });
      assert.equal(res.status, 401, url);
      const data = await res.json();
      assert.equal(data.error.code, -32001);
    }
    // Valid key via query string works too.
    const ok = await fetch(`${BASE_URL}/api/mcp?apiKey=${API_KEY}`, { method: "POST", headers, body });
    assert.equal(ok.status, 200);
  });
});

// ---------------------------------------------------------------------------
describe("2. MCP initialize + tools/list + create_proposal with exact Decimal totals", () => {
  test("initialize and tools/list expose the 4 tools", async () => {
    assert.equal(mcp.getServerVersion()?.name, "clausedrop");
    const { tools } = await mcp.listTools();
    assert.deepEqual(
      tools.map((t) => t.name).sort(),
      ["create_proposal", "get_proposal_analytics", "list_proposals", "update_proposal"],
    );
  });

  test("create_proposal persists accurate cents in PostgreSQL", async () => {
    const created = await createViaMcp("E2E decimal precision");
    assert.ok(created.publicClientUrl.endsWith(`/p/${created.slug}`));
    assert.ok(created.dashboardEditUrl.endsWith(`/dashboard/proposals/${created.proposalId}`));

    const p = await prisma.proposal.findUniqueOrThrow({
      where: { id: created.proposalId },
      include: { deliverables: { orderBy: { position: "asc" } }, milestones: { orderBy: { position: "asc" } }, auditEvents: true },
    });
    // 10×150=1500.00 · 12.5×133.33=1666.63 · 3.25×99.99=324.97
    assert.deepEqual(p.deliverables.map((d) => d.lineTotal.toFixed(2)), ["1500.00", "1666.63", "324.97"]);
    assert.equal(p.subtotal.toFixed(2), "3491.60");
    assert.equal(p.discountAmount.toFixed(2), "100.00");
    assert.equal(p.taxAmount.toFixed(2), "279.81"); // (3491.60 − 100) × 8.25%
    assert.equal(p.grandTotal.toFixed(2), "3671.41");
    assert.equal(p.status, "DRAFT");
    // Payment schedule sums exactly to the grand total.
    assert.deepEqual(p.milestones.map((m) => m.amount.toFixed(2)), ["1223.68", "1223.68", "1224.05"]);
    assert.ok(p.auditEvents.some((e) => e.actor === "CLAUDE_MCP" && e.action === "PROPOSAL_CREATED"));

    const list = await callTool<{ slug: string }[]>(mcp, "list_proposals", { status: "DRAFT" });
    assert.ok(list.data.some((r) => r.slug === created.slug));
  });

  test("create_proposal rejects invalid input via Zod", async () => {
    const r = await mcp.callTool({ name: "create_proposal", arguments: { clientName: "x", deliverables: [] } });
    assert.equal(r.isError, true);
  });
});

// ---------------------------------------------------------------------------
describe("3. Dashboard edit + publish updates PostgreSQL", () => {
  test("founder edits a Claude-created draft, then publishes it", async () => {
    const created = await createViaMcp("E2E dashboard edit");

    const unauth = await json("PATCH", `/api/proposals/${created.proposalId}`, { projectTitle: "hack" });
    assert.equal(unauth.status, 401);

    const page = await fetch(`${BASE_URL}/dashboard/proposals/${created.proposalId}`, { headers: { Cookie: cookie } });
    assert.equal(page.status, 200);

    const edit = await json(
      "PATCH",
      `/api/proposals/${created.proposalId}`,
      {
        executiveSummary: "Edited by a human in the dashboard.",
        taxRate: 0,
        discountAmount: 0,
        deliverables: [
          { title: "Discovery", description: "", hours: 8, rate: 150 },
          { title: "Build", description: "", hours: 20, rate: 150 },
        ],
      },
      cookie,
    );
    assert.equal(edit.status, 200);
    const body = await edit.json();
    assert.equal(body.proposal.grandTotal, "4200.00");

    let p = await prisma.proposal.findUniqueOrThrow({ where: { id: created.proposalId }, include: { milestones: true } });
    assert.equal(p.executiveSummary, "Edited by a human in the dashboard.");
    assert.equal(p.grandTotal.toFixed(2), "4200.00");
    assert.equal(p.status, "DRAFT");
    // Milestones rescaled to the new total, still summing exactly.
    assert.equal(p.milestones.reduce((a, m) => a + Number(m.amount), 0).toFixed(2), "4200.00");

    await publish(created.proposalId);
    p = await prisma.proposal.findUniqueOrThrow({ where: { id: created.proposalId }, include: { milestones: true } });
    assert.equal(p.status, "SENT");
    assert.ok(p.sentAt);
    const events = await prisma.auditEvent.findMany({ where: { proposalId: p.id, actor: "USER" } });
    assert.deepEqual(events.map((e) => e.action).sort(), ["PROPOSAL_SENT", "PROPOSAL_UPDATED"]);
  });
});

// ---------------------------------------------------------------------------
describe("4. Public client portal", () => {
  test("loads without login and increments viewCount", async () => {
    const created = await createViaMcp("E2E public portal");
    await publish(created.proposalId);
    const before = await prisma.proposal.findUniqueOrThrow({ where: { id: created.proposalId } });

    const res = await fetch(`${BASE_URL}/p/${created.slug}`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /E2E public portal/);
    assert.match(html, /\$3,671\.41/);

    const afterView = await prisma.proposal.findUniqueOrThrow({ where: { id: created.proposalId } });
    assert.equal(afterView.viewCount, before.viewCount + 1);
    assert.ok(afterView.lastViewedAt);

    // The owner previewing their own link is not counted as a client view.
    await fetch(`${BASE_URL}/p/${created.slug}`, { headers: { Cookie: cookie } });
    const afterOwner = await prisma.proposal.findUniqueOrThrow({ where: { id: created.proposalId } });
    assert.equal(afterOwner.viewCount, afterView.viewCount);

    // Signing does not re-render the page server-side (UI updates client-side), so the
    // only server hits after a client view are the sign API itself — no phantom views.
    const signRes = await json("POST", `/api/p/${created.slug}/sign`, {
      signerName: "View Check",
      signerTitle: "CTO",
      consent: true,
    });
    assert.equal(signRes.status, 200);
    const afterSign = await prisma.proposal.findUniqueOrThrow({ where: { id: created.proposalId } });
    assert.equal(afterSign.viewCount, afterView.viewCount);

    const missing = await fetch(`${BASE_URL}/p/definitely-not-a-slug`);
    assert.equal(missing.status, 404);
  });
});

// ---------------------------------------------------------------------------
describe("5. Client sign-off, receipt, and immutability", () => {
  test("drafts cannot be signed; consent is required", async () => {
    const draft = await createViaMcp("E2E unsigned draft");
    const r1 = await json("POST", `/api/p/${draft.slug}/sign`, { signerName: "Dana Client", signerTitle: "CEO", consent: true });
    assert.equal(r1.status, 409);
    await publish(draft.proposalId);
    const r2 = await json("POST", `/api/p/${draft.slug}/sign`, { signerName: "Dana Client", signerTitle: "CEO", consent: false });
    assert.equal(r2.status, 400);
  });

  test("signing records receipt + timestamp, sets APPROVED, and locks everything", async () => {
    const created = await createViaMcp("E2E sign-off");
    await publish(created.proposalId);

    // Two simultaneous signatures: exactly one wins.
    const sign = () =>
      json("POST", `/api/p/${created.slug}/sign`, { signerName: "Dana Client", signerTitle: "COO", consent: true });
    const results = await Promise.all([sign(), sign()]);
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 403]);
    const winner = results.find((r) => r.status === 200)!;
    const { receipt } = await winner.json();
    assert.match(receipt.receiptId, /^CD-\d{8}-[A-Z0-9]{6}$/);

    const p = await prisma.proposal.findUniqueOrThrow({ where: { id: created.proposalId } });
    assert.equal(p.status, "APPROVED");
    assert.equal(p.signerName, "Dana Client");
    assert.equal(p.signerTitle, "COO");
    assert.equal(p.receiptId, receipt.receiptId);
    assert.ok(p.signedAt);
    assert.match(p.ipHash ?? "", /^[a-f0-9]{64}$/);

    // Duplicate signature → 403
    assert.equal((await sign()).status, 403);
    // Dashboard edit → 403
    const dash = await json("PATCH", `/api/proposals/${created.proposalId}`, { discountAmount: 999 }, cookie);
    assert.equal(dash.status, 403);
    assert.equal((await dash.json()).error.code, "PROPOSAL_LOCKED");
    // MCP edit → tool error PROPOSAL_LOCKED (403)
    const m = await callTool(mcp, "update_proposal", { proposalId: created.proposalId, discountAmount: 999 });
    assert.equal(m.isError, true);
    assert.match(m.text, /PROPOSAL_LOCKED \(403\)/);
    // Revision after approval → 403
    const rev = await json("POST", `/api/p/${created.slug}/revision`, { note: "Please change everything" });
    assert.equal(rev.status, 403);

    const unchanged = await prisma.proposal.findUniqueOrThrow({ where: { id: created.proposalId } });
    assert.equal(unchanged.grandTotal.toFixed(2), "3671.41");
    assert.equal(unchanged.discountAmount.toFixed(2), "100.00");

    const html = await (await fetch(`${BASE_URL}/p/${created.slug}`)).text();
    assert.match(html, new RegExp(receipt.receiptId));
  });
});

// ---------------------------------------------------------------------------
describe("6. Revision request → Claude update → analytics", () => {
  test("client feedback flows back to Claude via MCP", async () => {
    const created = await createViaMcp("E2E revision loop");
    await publish(created.proposalId);
    await fetch(`${BASE_URL}/p/${created.slug}`); // one client view

    const note = "Please drop QA into phase 2 and reduce the build hours to 10.";
    const rev = await json("POST", `/api/p/${created.slug}/revision`, { note, authorName: "Dana Client" });
    assert.equal(rev.status, 200);
    const p = await prisma.proposal.findUniqueOrThrow({ where: { id: created.proposalId }, include: { revisions: true } });
    assert.equal(p.status, "CHANGES_REQUESTED");
    assert.equal(p.revisions.length, 1);
    assert.equal(p.revisions[0].note, note);

    type Analytics = {
      status: string;
      viewCount: number;
      revisionRequests: { note: string; resolved: boolean }[];
      recentActivity: { action: string }[];
      acceptance: unknown;
    };
    const a1 = await callTool<Analytics>(mcp, "get_proposal_analytics", { proposalId: created.slug });
    assert.equal(a1.isError, false, a1.text);
    assert.equal(a1.data.status, "CHANGES_REQUESTED");
    assert.equal(a1.data.viewCount, 1);
    assert.equal(a1.data.revisionRequests[0].note, note);
    assert.equal(a1.data.revisionRequests[0].resolved, false);
    assert.ok(a1.data.recentActivity.some((e) => e.action === "CLIENT_REVISION_REQUESTED"));
    assert.equal(a1.data.acceptance, null);

    // Claude applies the feedback and re-publishes.
    const upd = await callTool<{ status: string; proposal: { grandTotal: string } }>(mcp, "update_proposal", {
      proposalId: created.proposalId,
      deliverables: [
        { title: "Discovery", description: "Kickoff & interviews", hours: 10, rate: 150 },
        { title: "Build", description: "Implementation", hours: 10, rate: 133.33 },
      ],
      status: "SENT",
    });
    assert.equal(upd.isError, false, upd.text);
    // 1500 + 1333.30 = 2833.30 − 100 = 2733.30 + 8.25% (225.50) = 2958.80
    assert.equal(upd.data.proposal.grandTotal, "2958.80");
    assert.equal(upd.data.status, "SENT");

    const updated = await prisma.proposal.findUniqueOrThrow({
      where: { id: created.proposalId },
      include: { revisions: true, deliverables: true, milestones: true },
    });
    assert.equal(updated.status, "SENT");
    assert.equal(updated.deliverables.length, 2);
    assert.equal(updated.grandTotal.toFixed(2), "2958.80");
    assert.ok(updated.revisions[0].resolvedAt, "revision should be resolved on re-publish");
    assert.equal(updated.milestones.reduce((a, m) => a + Number(m.amount), 0).toFixed(2), "2958.80");

    const a2 = await callTool<Analytics>(mcp, "get_proposal_analytics", { proposalId: created.proposalId });
    assert.equal(a2.data.status, "SENT");
    assert.equal(a2.data.revisionRequests[0].resolved, true);
    assert.ok(a2.data.recentActivity.some((e) => e.action === "PROPOSAL_SENT"));
  });
});
