/**
 * Idempotent demo seed: `npm run db:seed`
 * - Upserts the demo user + demo API key (stored as SHA-256 only).
 * - Re-creates the two demo proposals with fixed ids/slugs, so re-running the
 *   seed resets the demo (e.g. after Northstar was signed during a walkthrough).
 * - Never touches proposals created by Claude — unless run with --fresh
 *   (`npm run db:reset`), which first deletes ALL of the demo user's proposals
 *   for a clean slate (e.g. right before recording a demo).
 */
import { AuditActor, Prisma, PrismaClient, ProposalStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import { allocate, computeTotals } from "../src/lib/money";

const prisma = new PrismaClient();

export const DEMO_EMAIL = "demo@clausedrop.io";
export const DEMO_PASSWORD = "DemoPass123!";
export const DEMO_API_KEY = "cd_live_volopay_demo_2026";
export const VELOCE_SLUG = "veloce-finops-audit";
export const NORTHSTAR_SLUG = "northstar-revops-q1";

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
const daysFromNow = (n: number) => new Date(Date.now() + n * 86_400_000);

interface SeedProposal {
  id: string;
  slug: string;
  clientName: string;
  clientEmail: string;
  projectTitle: string;
  executiveSummary: string;
  paymentTerms: string;
  validUntil: Date;
  taxRate: number;
  discountAmount: number;
  deliverables: { title: string; description: string; hours: number; rate: number }[];
  milestones: { title: string; dueInDays: number; percent: number }[];
}

async function upsertProposal(userId: string, s: SeedProposal) {
  const totals = computeTotals(s.deliverables, s.taxRate, s.discountAmount);
  const amounts = allocate(totals.grandTotal, s.milestones.map((m) => m.percent));
  await prisma.proposal.deleteMany({ where: { OR: [{ id: s.id }, { slug: s.slug }] } });
  return prisma.proposal.create({
    data: {
      id: s.id,
      slug: s.slug,
      userId,
      clientName: s.clientName,
      clientEmail: s.clientEmail,
      projectTitle: s.projectTitle,
      executiveSummary: s.executiveSummary,
      paymentTerms: s.paymentTerms,
      validUntil: s.validUntil,
      taxRate: totals.taxRate,
      discountAmount: totals.discountAmount,
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      grandTotal: totals.grandTotal,
      deliverables: {
        create: s.deliverables.map((d, i) => ({
          position: i,
          title: d.title,
          description: d.description,
          hours: new Prisma.Decimal(d.hours),
          rate: new Prisma.Decimal(d.rate),
          lineTotal: totals.lineTotals[i],
        })),
      },
      milestones: {
        create: s.milestones.map((m, i) => ({
          position: i,
          title: m.title,
          dueDate: daysFromNow(m.dueInDays),
          amount: amounts[i],
        })),
      },
    },
  });
}

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const user = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: { passwordHash, name: "Avery Founder", company: "ClauseDrop Studio" },
    create: { email: DEMO_EMAIL, passwordHash, name: "Avery Founder", company: "ClauseDrop Studio" },
  });

  await prisma.apiKey.upsert({
    where: { keyHash: sha256(DEMO_API_KEY) },
    update: { userId: user.id },
    create: {
      userId: user.id,
      label: "Demo MCP key",
      keyHash: sha256(DEMO_API_KEY),
      prefix: DEMO_API_KEY.slice(0, 12),
    },
  });

  if (process.argv.includes("--fresh")) {
    const { count } = await prisma.proposal.deleteMany({ where: { userId: user.id } });
    console.log(`--fresh: deleted ${count} existing proposal(s) for ${DEMO_EMAIL}`);
  }

  // --- Proposal 1: APPROVED, $14,500.00 ---------------------------------
  const veloce = await upsertProposal(user.id, {
    id: "seed_veloce_finops",
    slug: VELOCE_SLUG,
    clientName: "Veloce Retail Group",
    clientEmail: "cfo@veloceretail.example",
    projectTitle: "Cloud Infrastructure & FinOps Audit",
    executiveSummary:
      "Veloce's AWS spend grew 41% year-over-year while transaction volume grew 12%. This engagement delivers a forensic audit of your cloud footprint, a tagging and cost-allocation model your finance team can trust, and a prioritized savings roadmap.\n\nWe target 18–25% run-rate savings within two quarters without slowing product delivery, and leave your team with dashboards and guardrails so the savings stick.",
    paymentTerms: "50% due on signature, 50% on delivery of the final readout. Net 15. Payable by ACH or wire in USD.",
    validUntil: daysFromNow(30),
    taxRate: 0,
    discountAmount: 500,
    deliverables: [
      {
        title: "Cost discovery & tagging audit",
        description: "Inventory of all AWS accounts, untagged-spend analysis, and a cost-allocation tagging standard.",
        hours: 32,
        rate: 175,
      },
      {
        title: "Architecture & right-sizing review",
        description: "Compute, storage, and data-transfer review with right-sizing and commitment (Savings Plans/RI) recommendations.",
        hours: 28,
        rate: 175,
      },
      {
        title: "FinOps dashboards & guardrails",
        description: "Unit-cost dashboards, budget alerts, and anomaly detection wired to Slack.",
        hours: 20,
        rate: 175,
      },
      {
        title: "Executive savings roadmap & readout",
        description: "Prioritized 2-quarter roadmap with owners, effort, and savings estimates; live readout with leadership.",
        hours: 5,
        rate: 200,
      },
    ],
    milestones: [
      { title: "Deposit on signature", dueInDays: -12, percent: 50 },
      { title: "Final readout & handover", dueInDays: 18, percent: 50 },
    ],
  });
  const signedAt = daysFromNow(-12);
  await prisma.proposal.update({
    where: { id: veloce.id },
    data: {
      status: ProposalStatus.APPROVED,
      sentAt: daysFromNow(-14),
      viewCount: 7,
      lastViewedAt: daysFromNow(-12),
      signerName: "Marta Kowalski",
      signerTitle: "Chief Financial Officer",
      signedAt,
      ipHash: sha256("seed:veloce:203.0.113.24"),
      receiptId: "CD-SEED-VELOCE-7Q4K2M",
    },
  });
  await prisma.auditEvent.createMany({
    data: [
      { actor: AuditActor.CLAUDE_MCP, action: "PROPOSAL_CREATED", summary: "Draft created with 4 deliverable(s), total $14,500.00", at: -15 },
      { actor: AuditActor.USER, action: "PROPOSAL_UPDATED", summary: "Updated discountAmount. Total $15,000.00 → $14,500.00.", at: -14.5 },
      { actor: AuditActor.USER, action: "PROPOSAL_SENT", summary: "Published to client.", at: -14 },
      { actor: AuditActor.CLIENT, action: "CLIENT_VIEWED", summary: "Client opened the proposal link.", at: -13 },
      {
        actor: AuditActor.CLIENT,
        action: "CLIENT_SIGNED",
        summary: "Approved & signed by Marta Kowalski (Chief Financial Officer). Receipt CD-SEED-VELOCE-7Q4K2M. Pricing locked at $14,500.00.",
        at: -12,
      },
    ].map(({ at, ...e }) => ({ ...e, proposalId: veloce.id, createdAt: daysFromNow(at) })),
  });

  // --- Proposal 2: SENT, $8,200.00 ---------------------------------------
  const northstar = await upsertProposal(user.id, {
    id: "seed_northstar_revops",
    slug: NORTHSTAR_SLUG,
    clientName: "Northstar Logistics",
    clientEmail: "ops@northstarlogistics.example",
    projectTitle: "Q1 RevOps & Data Pipeline Architecture",
    executiveSummary:
      "Northstar's revenue data lives in four systems that disagree: HubSpot, NetSuite, the TMS, and spreadsheets. Forecast calls start with a reconciliation debate instead of decisions.\n\nThis Q1 engagement designs a single revenue data pipeline — from CRM and billing into a modeled warehouse — and ships the pipeline dashboards your sales and finance leaders will actually use. You exit Q1 with one trusted number for bookings, pipeline coverage, and net revenue retention.",
    paymentTerms: "40% on signature, 30% at pipeline go-live, 30% on final handover. Net 15. Payable by ACH or wire in USD.",
    validUntil: daysFromNow(21),
    taxRate: 2.5,
    discountAmount: 0,
    deliverables: [
      {
        title: "RevOps discovery & metric definitions",
        description: "Stakeholder interviews, current-state system map, and a signed-off metric dictionary (bookings, ARR, NRR, coverage).",
        hours: 20,
        rate: 160,
      },
      {
        title: "Data pipeline architecture & build",
        description: "HubSpot + NetSuite ingestion into the warehouse, dbt models, data-quality tests, and orchestration.",
        hours: 18,
        rate: 160,
      },
      {
        title: "Pipeline & forecast dashboards",
        description: "Executive forecast, pipeline coverage, and NRR dashboards with drill-down; enablement session for sales and finance.",
        hours: 12,
        rate: 160,
      },
    ],
    milestones: [
      { title: "Deposit on signature", dueInDays: 3, percent: 40 },
      { title: "Pipeline go-live", dueInDays: 35, percent: 30 },
      { title: "Final handover", dueInDays: 60, percent: 30 },
    ],
  });
  await prisma.proposal.update({
    where: { id: northstar.id },
    data: { status: ProposalStatus.SENT, sentAt: daysFromNow(-2), viewCount: 2, lastViewedAt: daysFromNow(-1) },
  });
  await prisma.auditEvent.createMany({
    data: [
      { actor: AuditActor.CLAUDE_MCP, action: "PROPOSAL_CREATED", summary: "Draft created with 3 deliverable(s), total $8,200.00", at: -3 },
      { actor: AuditActor.USER, action: "PROPOSAL_SENT", summary: "Published to client.", at: -2 },
      { actor: AuditActor.CLIENT, action: "CLIENT_VIEWED", summary: "Client opened the proposal link.", at: -1 },
    ].map(({ at, ...e }) => ({ ...e, proposalId: northstar.id, createdAt: daysFromNow(at) })),
  });

  const check = await prisma.proposal.findMany({
    where: { id: { in: [veloce.id, northstar.id] } },
    select: { slug: true, status: true, grandTotal: true },
  });
  console.log("Seeded demo user:", DEMO_EMAIL);
  for (const p of check) console.log(`  ${p.slug.padEnd(22)} ${p.status.padEnd(9)} $${p.grandTotal.toFixed(2)}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
