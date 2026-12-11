import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { proposalInclude, serializeProposal } from "@/lib/proposals";
import { baseUrlFrom } from "@/lib/url";
import { ProposalEditor } from "./editor";

export const metadata: Metadata = { title: "Edit proposal" };
export const dynamic = "force-dynamic";

export default async function ProposalPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const p = await prisma.proposal.findFirst({
    where: { id, userId: user.id },
    include: {
      ...proposalInclude,
      auditEvents: { orderBy: { createdAt: "desc" }, take: 50 },
      revisions: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!p) notFound();

  const baseUrl = baseUrlFrom(await headers());
  const proposal = serializeProposal(p);

  return (
    <div className="space-y-6">
      <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-900">
        <ArrowLeft className="size-4" /> All proposals
      </Link>
      <ProposalEditor
        key={proposal.id}
        proposal={proposal}
        publicUrl={`${baseUrl}/p/${p.slug}`}
        events={p.auditEvents.map((e) => ({
          id: e.id,
          actor: e.actor,
          action: e.action,
          summary: e.summary,
          createdAt: e.createdAt.toISOString(),
        }))}
        revisions={p.revisions.map((r) => ({
          id: r.id,
          authorName: r.authorName,
          note: r.note,
          createdAt: r.createdAt.toISOString(),
          resolved: !!r.resolvedAt,
        }))}
      />
    </div>
  );
}
