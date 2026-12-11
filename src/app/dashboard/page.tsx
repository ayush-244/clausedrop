import { ProposalStatus } from "@prisma/client";
import { Bot, ExternalLink, Eye } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { StatusBadge, timeAgo } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { DEMO_API_KEY } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { D, formatUSD } from "@/lib/money";
import { baseUrlFrom } from "@/lib/url";
import { McpSetup } from "./mcp-setup";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireUser();
  const baseUrl = baseUrlFrom(await headers());
  const proposals = await prisma.proposal.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    include: { revisions: { where: { resolvedAt: null }, select: { id: true } } },
  });

  const sum = (ps: typeof proposals) => ps.reduce((a, p) => a.add(p.grandTotal), D(0));
  const approved = proposals.filter((p) => p.status === ProposalStatus.APPROVED);
  const pending = proposals.filter(
    (p) => p.status === ProposalStatus.SENT || p.status === ProposalStatus.CHANGES_REQUESTED,
  );
  const drafts = proposals.filter((p) => p.status === ProposalStatus.DRAFT);

  const kpis = [
    { label: "Total pipeline value", value: formatUSD(sum(proposals)), sub: `${proposals.length} proposals` },
    { label: "Approved revenue", value: formatUSD(sum(approved)), sub: `${approved.length} signed` },
    { label: "Pending sign-off", value: formatUSD(sum(pending)), sub: `${pending.length} awaiting client` },
    { label: "Drafts to review", value: String(drafts.length), sub: "from Claude or manual" },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Proposals</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Claude drafts over MCP. You review, publish, and track sign-off here.
          </p>
        </div>
      </div>

      <McpSetup baseUrl={baseUrl} apiKey={DEMO_API_KEY} />
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Key metrics">
        {kpis.map((k) => (
          <div key={k.label} className="card p-4">
            <div className="text-xs font-medium text-zinc-500">{k.label}</div>
            <div className="mt-1.5 text-2xl font-semibold tabular-nums tracking-tight" data-kpi={k.label}>
              {k.value}
            </div>
            <div className="mt-0.5 text-xs text-zinc-400">{k.sub}</div>
          </div>
        ))}
      </section>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
          <h2 className="text-sm font-semibold">Pipeline</h2>
          <span className="text-xs text-zinc-500">Newest activity first</span>
        </div>
        {proposals.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <Bot className="size-8 text-zinc-300" />
            <p className="mt-3 text-sm font-medium">No proposals yet</p>
            <p className="mt-1 max-w-sm text-sm text-zinc-500">
              Connect Claude using the MCP setup above, then ask it to draft a proposal.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 text-left text-xs text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Proposal</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Total</th>
                  <th className="hidden px-4 py-2.5 text-right font-medium md:table-cell">Views</th>
                  <th className="hidden px-4 py-2.5 font-medium md:table-cell">Last viewed</th>
                  <th className="hidden px-4 py-2.5 font-medium sm:table-cell">Updated</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {proposals.map((p) => (
                  <tr key={p.id} className="group hover:bg-zinc-50/70">
                    <td className="px-4 py-3">
                      <Link href={`/dashboard/proposals/${p.id}`} className="font-medium text-zinc-900 hover:underline">
                        {p.projectTitle}
                      </Link>
                      <div className="text-xs text-zinc-500">
                        {p.clientName}
                        {p.revisions.length > 0 && (
                          <span className="ml-2 text-amber-700">· {p.revisions.length} revision request</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">{formatUSD(p.grandTotal)}</td>
                    <td className="hidden px-4 py-3 text-right tabular-nums text-zinc-600 md:table-cell">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="size-3.5 text-zinc-400" />
                        {p.viewCount}
                      </span>
                    </td>
                    <td className="hidden px-4 py-3 text-zinc-600 md:table-cell">{timeAgo(p.lastViewedAt)}</td>
                    <td className="hidden px-4 py-3 text-zinc-600 sm:table-cell">{timeAgo(p.updatedAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-1">
                        <Link href={`/dashboard/proposals/${p.id}`} className="btn-secondary px-2.5 py-1 text-xs">
                          {p.status === ProposalStatus.APPROVED ? "View" : "Edit"}
                        </Link>
                        <a
                          href={`/p/${p.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-ghost px-2 py-1 text-xs"
                          title="Open client link"
                        >
                          <ExternalLink className="size-3.5" />
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
