import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { AuditActor, ProposalStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db";
import {
  DomainError,
  createProposal,
  getProposalAnalytics,
  proposalUrls,
  serializeProposal,
  updateProposal,
} from "../proposals";
import { proposalFieldsShape, updateProposalShape } from "../validation";

export interface McpContext {
  userId: string;
  baseUrl: string;
}

const INSTRUCTIONS = `ClauseDrop stores client proposals / scopes of work that YOU draft.
Workflow: draft the proposal yourself, call create_proposal (it is saved as DRAFT), then share the dashboardEditUrl so the founder can review and publish.
Money is USD. Each deliverable is hours × hourly rate. Tax is a percent applied after the flat discount.
When a client requests changes, call get_proposal_analytics to read their feedback and the current scope, then call update_proposal (set status "SENT" to re-publish).
APPROVED proposals are signed and locked; they cannot be edited.`;

function ok(headline: string, data: unknown): CallToolResult {
  return { content: [{ type: "text", text: `${headline}\n\n${JSON.stringify(data, null, 2)}` }] };
}

function fail(err: unknown): CallToolResult {
  if (err instanceof DomainError) {
    return { isError: true, content: [{ type: "text", text: `${err.code} (${err.status}): ${err.message}` }] };
  }
  console.error("[mcp] tool error", err);
  return { isError: true, content: [{ type: "text", text: "INTERNAL_ERROR (500): Unexpected server error." }] };
}

export function buildMcpServer(ctx: McpContext) {
  const server = new McpServer(
    { name: "clausedrop", title: "ClauseDrop", version: "1.0.0" },
    { instructions: INSTRUCTIONS },
  );

  // 1. create_proposal ---------------------------------------------------
  server.registerTool(
    "create_proposal",
    {
      title: "Create proposal",
      description:
        "Save a new client proposal / scope of work as a DRAFT. Provide deliverables (hours × USD rate), optional tax %, flat discount, and a payment schedule. Returns the proposal id, slug, dashboard edit URL and public client URL.",
      inputSchema: proposalFieldsShape,
    },
    async (args) => {
      try {
        const { proposal, warnings } = await createProposal(ctx.userId, args, AuditActor.CLAUDE_MCP);
        const urls = proposalUrls(proposal, ctx.baseUrl);
        return ok(
          `Created DRAFT proposal "${proposal.projectTitle}" for ${proposal.clientName} — grand total $${proposal.grandTotal.toFixed(2)}. Ask the founder to review it at ${urls.dashboardEditUrl} and click "Publish / Mark Sent".`,
          {
            proposalId: proposal.id,
            slug: proposal.slug,
            status: proposal.status,
            ...urls,
            totals: {
              subtotal: proposal.subtotal.toFixed(2),
              discountAmount: proposal.discountAmount.toFixed(2),
              taxRate: proposal.taxRate.toFixed(2),
              taxAmount: proposal.taxAmount.toFixed(2),
              grandTotal: proposal.grandTotal.toFixed(2),
            },
            milestones: proposal.milestones.map((m) => ({ title: m.title, amount: m.amount.toFixed(2) })),
            warnings,
          },
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  // 2. list_proposals ----------------------------------------------------
  server.registerTool(
    "list_proposals",
    {
      title: "List proposals",
      description: "List your proposals (newest first) with status, client, grand total, view count and URLs.",
      inputSchema: {
        status: z
          .enum(["DRAFT", "SENT", "APPROVED", "CHANGES_REQUESTED"])
          .optional()
          .describe("Filter by status"),
        limit: z.coerce.number().int().min(1).max(100).default(25).describe("Max results"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ status, limit }) => {
      try {
        const rows = await prisma.proposal.findMany({
          where: { userId: ctx.userId, ...(status ? { status: status as ProposalStatus } : {}) },
          orderBy: { updatedAt: "desc" },
          take: limit,
        });
        return ok(
          `${rows.length} proposal(s)${status ? ` with status ${status}` : ""}.`,
          rows.map((p) => ({
            proposalId: p.id,
            slug: p.slug,
            projectTitle: p.projectTitle,
            clientName: p.clientName,
            status: p.status,
            grandTotal: p.grandTotal.toFixed(2),
            viewCount: p.viewCount,
            lastViewedAt: p.lastViewedAt?.toISOString() ?? null,
            updatedAt: p.updatedAt.toISOString(),
            ...proposalUrls(p, ctx.baseUrl),
          })),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  // 3. update_proposal ---------------------------------------------------
  server.registerTool(
    "update_proposal",
    {
      title: "Update proposal",
      description:
        "Update an existing (not yet APPROVED) proposal: client details, summary, payment terms, tax, discount, deliverables (full replacement), milestones (full replacement), or status DRAFT/SENT. Totals are recalculated server-side. APPROVED proposals are locked and the call is rejected.",
      inputSchema: {
        proposalId: z.string().min(1).describe("Proposal id or slug"),
        ...updateProposalShape,
      },
    },
    async ({ proposalId, ...patch }) => {
      try {
        const { proposal, warnings, changed } = await updateProposal(
          ctx.userId,
          proposalId,
          patch,
          AuditActor.CLAUDE_MCP,
        );
        return ok(
          `Updated "${proposal.projectTitle}" — status ${proposal.status}, grand total $${proposal.grandTotal.toFixed(2)}.`,
          {
            proposalId: proposal.id,
            slug: proposal.slug,
            status: proposal.status,
            changed,
            warnings,
            ...proposalUrls(proposal, ctx.baseUrl),
            proposal: serializeProposal(proposal),
          },
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  // 4. get_proposal_analytics -------------------------------------------
  server.registerTool(
    "get_proposal_analytics",
    {
      title: "Proposal analytics",
      description:
        "Engagement and sign-off details for one proposal: status, view count, last viewed, acceptance receipt (if signed), client revision requests, recent audit log, and the current scope/pricing snapshot (use it before update_proposal).",
      inputSchema: { proposalId: z.string().min(1).describe("Proposal id or slug") },
      annotations: { readOnlyHint: true },
    },
    async ({ proposalId }) => {
      try {
        const p = await getProposalAnalytics(ctx.userId, proposalId);
        const open = p.revisions.filter((r) => !r.resolvedAt);
        return ok(
          `"${p.projectTitle}" is ${p.status}; viewed ${p.viewCount} time(s)${p.lastViewedAt ? `, last ${p.lastViewedAt.toISOString()}` : ""}${open.length ? `; ${open.length} open revision request(s)` : ""}.`,
          {
            proposalId: p.id,
            slug: p.slug,
            status: p.status,
            viewCount: p.viewCount,
            lastViewedAt: p.lastViewedAt?.toISOString() ?? null,
            sentAt: p.sentAt?.toISOString() ?? null,
            acceptance: p.signedAt
              ? {
                  receiptId: p.receiptId,
                  signerName: p.signerName,
                  signerTitle: p.signerTitle,
                  signedAt: p.signedAt.toISOString(),
                  ipHashPrefix: p.ipHash?.slice(0, 12) ?? null,
                  lockedGrandTotal: p.grandTotal.toFixed(2),
                }
              : null,
            revisionRequests: p.revisions.map((r) => ({
              id: r.id,
              authorName: r.authorName,
              note: r.note,
              createdAt: r.createdAt.toISOString(),
              resolved: !!r.resolvedAt,
            })),
            recentActivity: p.auditEvents.map((a) => ({
              at: a.createdAt.toISOString(),
              actor: a.actor,
              action: a.action,
              summary: a.summary,
            })),
            ...proposalUrls(p, ctx.baseUrl),
            currentProposal: serializeProposal(p),
          },
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  return server;
}
