import { AuditActor, Prisma, ProposalStatus } from "@prisma/client";
import { customAlphabet } from "nanoid";
import { prisma } from "./db";
import { D, allocate, cents, computeTotals, formatUSD } from "./money";
import type { CreateProposalInput, UpdateProposalInput } from "./validation";

// ---------------------------------------------------------------------------
// Errors carry an HTTP status so API routes and MCP tools can map them cleanly.
// ---------------------------------------------------------------------------
export class DomainError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export const lockedError = () =>
  new DomainError(
    "PROPOSAL_LOCKED",
    403,
    "This proposal has been APPROVED and signed by the client. It is locked and can no longer be edited.",
  );
export const notFoundError = () => new DomainError("NOT_FOUND", 404, "Proposal not found.");

const slugId = customAlphabet("abcdefghijkmnpqrstuvwxyz23456789", 10);
const receiptSuffix = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 6);

const TX = { maxWait: 10_000, timeout: 20_000 } as const;

export const proposalInclude = {
  deliverables: { orderBy: { position: "asc" } },
  milestones: { orderBy: { position: "asc" } },
} satisfies Prisma.ProposalInclude;

export type ProposalWithItems = Prisma.ProposalGetPayload<{ include: typeof proposalInclude }>;

const toDate = (s: string | null | undefined) => (s ? new Date(s) : null);

// ---------------------------------------------------------------------------
// Milestones: amount, percent, or unspecified (shares the remainder evenly).
// ---------------------------------------------------------------------------
type MilestoneIn = NonNullable<CreateProposalInput["milestones"]>[number];

export function buildMilestones(grandTotal: Prisma.Decimal, inputs: MilestoneIn[] | undefined) {
  const list: MilestoneIn[] =
    inputs && inputs.length > 0
      ? inputs
      : [
          { title: "Deposit on signature", percent: 50 },
          { title: "Final delivery & handover", percent: 50 },
        ];

  const allPercent = list.every((m) => m.amount == null && m.percent != null);
  const pctSum = list.reduce((a, m) => a.add(D(m.percent ?? 0)), D(0));

  let amounts: Prisma.Decimal[];
  if (allPercent && pctSum.eq(100)) {
    // Exact split; last milestone absorbs rounding pennies.
    amounts = allocate(grandTotal, list.map((m) => m.percent!));
  } else {
    const fixed = list.map((m) =>
      m.amount != null ? cents(D(m.amount)) : m.percent != null ? cents(grandTotal.mul(D(m.percent)).div(100)) : null,
    );
    const assigned = fixed.reduce<Prisma.Decimal>((a, v) => (v ? a.add(v) : a), D(0));
    const open = fixed.filter((v) => v == null).length;
    const shares = open ? allocate(Prisma.Decimal.max(grandTotal.sub(assigned), 0), Array(open).fill(1)) : [];
    amounts = fixed.map((v) => v ?? shares.shift()!);
  }

  const rows = list.map((m, i) => ({
    position: i,
    title: m.title,
    dueDate: toDate(m.dueDate ?? null),
    amount: amounts[i],
  }));
  return { rows, warnings: scheduleWarnings(grandTotal, amounts) };
}

function scheduleWarnings(grandTotal: Prisma.Decimal, amounts: Prisma.Decimal[]) {
  const sum = amounts.reduce((a, b) => a.add(b), D(0));
  return sum.eq(grandTotal)
    ? []
    : [`Payment schedule totals ${formatUSD(sum)} but grand total is ${formatUSD(grandTotal)}.`];
}

// ---------------------------------------------------------------------------
// Serialization (Decimal → string) for JSON / MCP / client components.
// ---------------------------------------------------------------------------
export function proposalUrls(p: { id: string; slug: string }, baseUrl: string) {
  return {
    dashboardEditUrl: `${baseUrl}/dashboard/proposals/${p.id}`,
    publicClientUrl: `${baseUrl}/p/${p.slug}`,
  };
}

export function serializeProposal(p: ProposalWithItems) {
  return {
    id: p.id,
    slug: p.slug,
    status: p.status,
    clientName: p.clientName,
    clientEmail: p.clientEmail,
    projectTitle: p.projectTitle,
    executiveSummary: p.executiveSummary,
    paymentTerms: p.paymentTerms,
    validUntil: p.validUntil?.toISOString().slice(0, 10) ?? null,
    currency: p.currency,
    taxRate: p.taxRate.toFixed(2),
    discountAmount: p.discountAmount.toFixed(2),
    subtotal: p.subtotal.toFixed(2),
    taxAmount: p.taxAmount.toFixed(2),
    grandTotal: p.grandTotal.toFixed(2),
    sentAt: p.sentAt?.toISOString() ?? null,
    viewCount: p.viewCount,
    lastViewedAt: p.lastViewedAt?.toISOString() ?? null,
    signerName: p.signerName,
    signerTitle: p.signerTitle,
    signedAt: p.signedAt?.toISOString() ?? null,
    receiptId: p.receiptId,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    deliverables: p.deliverables.map((d) => ({
      id: d.id,
      title: d.title,
      description: d.description,
      hours: d.hours.toFixed(2),
      rate: d.rate.toFixed(2),
      lineTotal: d.lineTotal.toFixed(2),
    })),
    milestones: p.milestones.map((m) => ({
      id: m.id,
      title: m.title,
      dueDate: m.dueDate?.toISOString().slice(0, 10) ?? null,
      amount: m.amount.toFixed(2),
    })),
  };
}
export type SerializedProposal = ReturnType<typeof serializeProposal>;

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------
export async function findOwnedProposal(userId: string, idOrSlug: string) {
  const p = await prisma.proposal.findFirst({
    where: { userId, OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    include: proposalInclude,
  });
  if (!p) throw notFoundError();
  return p;
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------
export async function createProposal(userId: string, input: CreateProposalInput, actor: AuditActor) {
  const totals = computeTotals(input.deliverables, input.taxRate, input.discountAmount);
  const { rows: milestones, warnings } = buildMilestones(totals.grandTotal, input.milestones);

  const proposal = await prisma.proposal.create({
    data: {
      slug: slugId(),
      userId,
      clientName: input.clientName,
      clientEmail: input.clientEmail,
      projectTitle: input.projectTitle,
      executiveSummary: input.executiveSummary,
      paymentTerms: input.paymentTerms,
      validUntil: toDate(input.validUntil),
      taxRate: totals.taxRate,
      discountAmount: totals.discountAmount,
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      grandTotal: totals.grandTotal,
      status: ProposalStatus.DRAFT,
      deliverables: {
        create: input.deliverables.map((d, i) => ({
          position: i,
          title: d.title,
          description: d.description,
          hours: D(d.hours),
          rate: D(d.rate),
          lineTotal: totals.lineTotals[i],
        })),
      },
      milestones: { create: milestones },
      auditEvents: {
        create: {
          actor,
          action: "PROPOSAL_CREATED",
          summary: `Draft created with ${input.deliverables.length} deliverable(s), total ${formatUSD(totals.grandTotal)}`,
          metadata: { grandTotal: totals.grandTotal.toFixed(2) },
        },
      },
    },
    include: proposalInclude,
  });
  return { proposal, warnings };
}

// ---------------------------------------------------------------------------
// Update (Dashboard + MCP). Rejects APPROVED proposals atomically.
// ---------------------------------------------------------------------------
export async function updateProposal(
  userId: string,
  idOrSlug: string,
  input: UpdateProposalInput,
  actor: AuditActor,
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.proposal.findFirst({
      where: { userId, OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      include: proposalInclude,
    });
    if (!existing) throw notFoundError();
    if (existing.status === ProposalStatus.APPROVED) throw lockedError();

    const changed: string[] = [];
    const scalar: Prisma.ProposalUpdateManyMutationInput = {};
    for (const key of ["clientName", "clientEmail", "projectTitle", "executiveSummary", "paymentTerms"] as const) {
      const v = input[key];
      if (v !== undefined && v !== existing[key]) {
        scalar[key] = v;
        changed.push(key);
      }
    }
    if (input.validUntil !== undefined) {
      const next = toDate(input.validUntil);
      if ((next?.getTime() ?? null) !== (existing.validUntil?.getTime() ?? null)) {
        scalar.validUntil = next;
        changed.push("validUntil");
      }
    }

    // Pricing
    const lines = input.deliverables ?? existing.deliverables.map((d) => ({ hours: d.hours, rate: d.rate }));
    const totals = computeTotals(
      lines,
      input.taxRate ?? existing.taxRate,
      input.discountAmount ?? existing.discountAmount,
    );
    const pricingChanged =
      !totals.grandTotal.eq(existing.grandTotal) ||
      !totals.subtotal.eq(existing.subtotal) ||
      !totals.taxRate.eq(existing.taxRate) ||
      !totals.discountAmount.eq(existing.discountAmount);
    if (input.deliverables) changed.push("deliverables");
    if (input.taxRate !== undefined && !totals.taxRate.eq(existing.taxRate)) changed.push("taxRate");
    if (input.discountAmount !== undefined && !totals.discountAmount.eq(existing.discountAmount))
      changed.push("discountAmount");
    Object.assign(scalar, {
      taxRate: totals.taxRate,
      discountAmount: totals.discountAmount,
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      grandTotal: totals.grandTotal,
    });

    // Status
    const now = new Date();
    let resolveRevisions = false;
    if (input.status && input.status !== existing.status) {
      scalar.status = input.status;
      changed.push(`status→${input.status}`);
    }
    if (input.status === ProposalStatus.SENT) {
      scalar.sentAt = now;
      resolveRevisions = true;
    }

    // Conditional write: if a client signed between our read and this write, this matches 0 rows.
    const res = await tx.proposal.updateMany({
      where: { id: existing.id, status: { not: ProposalStatus.APPROVED } },
      data: scalar,
    });
    if (res.count === 0) throw lockedError();

    if (input.deliverables) {
      await tx.deliverable.deleteMany({ where: { proposalId: existing.id } });
      await tx.deliverable.createMany({
        data: input.deliverables.map((d, i) => ({
          proposalId: existing.id,
          position: i,
          title: d.title,
          description: d.description,
          hours: D(d.hours),
          rate: D(d.rate),
          lineTotal: totals.lineTotals[i],
        })),
      });
    }

    let warnings: string[] = [];
    if (input.milestones || pricingChanged) {
      let rows;
      if (input.milestones) {
        ({ rows, warnings } = buildMilestones(totals.grandTotal, input.milestones));
        changed.push("milestones");
      } else {
        // Keep the founder's schedule shape; rescale to the new total.
        const amounts = allocate(
          totals.grandTotal,
          existing.milestones.map((m) => m.amount),
        );
        rows = existing.milestones.map((m, i) => ({
          position: i,
          title: m.title,
          dueDate: m.dueDate,
          amount: amounts[i],
        }));
        if (rows.length === 0) ({ rows, warnings } = buildMilestones(totals.grandTotal, undefined));
      }
      await tx.milestone.deleteMany({ where: { proposalId: existing.id } });
      await tx.milestone.createMany({ data: rows.map((r) => ({ ...r, proposalId: existing.id })) });
    }

    if (resolveRevisions) {
      await tx.clientRevision.updateMany({
        where: { proposalId: existing.id, resolvedAt: null },
        data: { resolvedAt: now },
      });
    }

    const totalNote = pricingChanged
      ? ` Total ${formatUSD(existing.grandTotal)} → ${formatUSD(totals.grandTotal)}.`
      : "";
    const published = input.status === ProposalStatus.SENT;
    await tx.auditEvent.create({
      data: {
        proposalId: existing.id,
        actor,
        action: published ? "PROPOSAL_SENT" : "PROPOSAL_UPDATED",
        summary: published
          ? `Published to client${changed.length > 1 ? ` with changes to ${changed.filter((c) => !c.startsWith("status")).join(", ")}` : ""}.${totalNote}`
          : changed.length
            ? `Updated ${changed.join(", ")}.${totalNote}`
            : "Saved with no changes.",
        metadata: { changed, grandTotal: totals.grandTotal.toFixed(2) },
      },
    });

    const proposal = await tx.proposal.findUniqueOrThrow({ where: { id: existing.id }, include: proposalInclude });
    return { proposal, warnings, changed };
  }, TX);
}

// ---------------------------------------------------------------------------
// Public client portal
// ---------------------------------------------------------------------------
const VIEW_AUDIT_WINDOW_MS = 30 * 60 * 1000;

/** Increment view counter; logs a CLIENT_VIEWED audit event at most once per 30 min. */
export async function recordView(proposalId: string, previousViewedAt: Date | null) {
  const now = new Date();
  await prisma.proposal.update({
    where: { id: proposalId },
    data: { viewCount: { increment: 1 }, lastViewedAt: now },
  });
  if (!previousViewedAt || now.getTime() - previousViewedAt.getTime() > VIEW_AUDIT_WINDOW_MS) {
    await prisma.auditEvent.create({
      data: { proposalId, actor: AuditActor.CLIENT, action: "CLIENT_VIEWED", summary: "Client opened the proposal link." },
    });
  }
}

export async function signProposal(
  slug: string,
  input: { signerName: string; signerTitle: string },
  ipHash: string,
) {
  return prisma.$transaction(async (tx) => {
    const p = await tx.proposal.findUnique({ where: { slug } });
    if (!p) throw notFoundError();
    if (p.status === ProposalStatus.APPROVED)
      throw new DomainError("ALREADY_SIGNED", 403, "This proposal has already been approved and signed.");
    if (p.status === ProposalStatus.DRAFT)
      throw new DomainError("NOT_PUBLISHED", 409, "This proposal is still a draft and cannot be signed yet.");

    const signedAt = new Date();
    const receiptId = `CD-${signedAt.toISOString().slice(0, 10).replace(/-/g, "")}-${receiptSuffix()}`;
    const res = await tx.proposal.updateMany({
      where: { id: p.id, status: { in: [ProposalStatus.SENT, ProposalStatus.CHANGES_REQUESTED] } },
      data: {
        status: ProposalStatus.APPROVED,
        signerName: input.signerName,
        signerTitle: input.signerTitle,
        signedAt,
        ipHash,
        receiptId,
      },
    });
    if (res.count === 0)
      throw new DomainError("ALREADY_SIGNED", 403, "This proposal has already been approved and signed.");

    await tx.clientRevision.updateMany({ where: { proposalId: p.id, resolvedAt: null }, data: { resolvedAt: signedAt } });
    await tx.auditEvent.create({
      data: {
        proposalId: p.id,
        actor: AuditActor.CLIENT,
        action: "CLIENT_SIGNED",
        summary: `Approved & signed by ${input.signerName} (${input.signerTitle}). Receipt ${receiptId}. Pricing locked at ${formatUSD(p.grandTotal)}.`,
        metadata: { receiptId, grandTotal: p.grandTotal.toFixed(2), ipHash: ipHash.slice(0, 12) },
      },
    });
    return { receiptId, signedAt, grandTotal: p.grandTotal.toFixed(2), signerName: input.signerName, signerTitle: input.signerTitle };
  }, TX);
}

export async function requestRevision(slug: string, input: { note: string; authorName?: string }) {
  return prisma.$transaction(async (tx) => {
    const p = await tx.proposal.findUnique({ where: { slug } });
    if (!p) throw notFoundError();
    if (p.status === ProposalStatus.APPROVED) throw lockedError();
    if (p.status === ProposalStatus.DRAFT)
      throw new DomainError("NOT_PUBLISHED", 409, "This proposal is still a draft.");

    const res = await tx.proposal.updateMany({
      where: { id: p.id, status: { in: [ProposalStatus.SENT, ProposalStatus.CHANGES_REQUESTED] } },
      data: { status: ProposalStatus.CHANGES_REQUESTED },
    });
    if (res.count === 0) throw lockedError();

    const revision = await tx.clientRevision.create({
      data: { proposalId: p.id, note: input.note, authorName: input.authorName || null },
    });
    await tx.auditEvent.create({
      data: {
        proposalId: p.id,
        actor: AuditActor.CLIENT,
        action: "CLIENT_REVISION_REQUESTED",
        summary: `${input.authorName || "Client"} requested changes: “${input.note.slice(0, 140)}${input.note.length > 140 ? "…" : ""}”`,
        metadata: { revisionId: revision.id },
      },
    });
    return revision;
  }, TX);
}

// ---------------------------------------------------------------------------
// Analytics (used by MCP get_proposal_analytics)
// ---------------------------------------------------------------------------
export async function getProposalAnalytics(userId: string, idOrSlug: string) {
  const p = await prisma.proposal.findFirst({
    where: { userId, OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    include: {
      ...proposalInclude,
      revisions: { orderBy: { createdAt: "desc" } },
      auditEvents: { orderBy: { createdAt: "desc" }, take: 25 },
    },
  });
  if (!p) throw notFoundError();
  return p;
}
