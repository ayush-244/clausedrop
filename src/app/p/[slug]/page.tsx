import { ProposalStatus } from "@prisma/client";
import { FileSignature } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { formatDate } from "@/components/ui";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatUSD } from "@/lib/money";
import { proposalInclude, recordView } from "@/lib/proposals";
import { ClientActions, LiveStatusBadge, PrintButton } from "./client-actions";
import { SignedReceipt } from "./signed-receipt";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const load = cache((slug: string) =>
  prisma.proposal.findUnique({
    where: { slug },
    include: { ...proposalInclude, user: { select: { id: true, name: true, company: true, email: true } } },
  }),
);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await load((await params).slug);
  return {
    title: p ? `${p.projectTitle} — ${p.clientName}` : "Proposal not found",
    robots: { index: false, follow: false },
  };
}

export default async function PublicProposalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await load(slug);
  if (!p) notFound();

  // Every render is a real page load: the portal never refreshes itself (sign/revise update
  // the UI client-side), so only the owner previewing their own link is excluded.
  const viewer = await getSessionUser();
  const isOwner = viewer?.id === p.userId;
  if (!isOwner) await recordView(p.id, p.lastViewedAt);

  const preparedBy = p.user.company ? `${p.user.name}, ${p.user.company}` : p.user.name;
  const approved = p.status === ProposalStatus.APPROVED;

  return (
    <div className="min-h-screen bg-zinc-100/70 py-8 print:bg-white print:py-0">
      <div className="mx-auto max-w-3xl px-4 print:max-w-none print:px-0">
        {/* Toolbar */}
        <div className="mb-4 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-700">
            <span className="grid size-6 place-items-center rounded-md bg-zinc-900 text-white">
              <FileSignature className="size-3.5" />
            </span>
            ClauseDrop
          </div>
          <PrintButton />
        </div>

        {isOwner && (
          <div className="mb-4 rounded-lg bg-sky-50 px-4 py-2 text-sm text-sky-800 ring-1 ring-sky-200 print:hidden">
            You&apos;re previewing your own proposal — this visit isn&apos;t counted as a client view.
          </div>
        )}
        {p.status === ProposalStatus.DRAFT && (
          <div className="mb-4 rounded-lg bg-zinc-900 px-4 py-2 text-sm text-white print:hidden">
            Draft preview — this proposal hasn&apos;t been issued yet, so it can&apos;t be signed.
          </div>
        )}

        <article className="card overflow-hidden print:border-0 print:shadow-none">
          {/* Cover */}
          <header className="border-b border-zinc-200 px-8 py-8 sm:px-10">
            <div className="flex items-start justify-between gap-4">
              <p className="eyebrow">Proposal & Scope of Work</p>
              <LiveStatusBadge initial={p.status} />
            </div>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-900">{p.projectTitle}</h1>
            <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-4 text-sm sm:grid-cols-4">
              <Meta label="Prepared for" value={p.clientName} />
              <Meta label="Prepared by" value={preparedBy} />
              <Meta label="Issued" value={formatDate(p.sentAt ?? p.createdAt)} />
              <Meta label="Valid until" value={formatDate(p.validUntil)} />
            </dl>
          </header>

          <div className="space-y-10 px-8 py-8 sm:px-10">
            <section>
              <h2 className="eyebrow">Executive summary</h2>
              <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-zinc-700">
                {p.executiveSummary.split(/\n{2,}/).map((para, i) => (
                  <p key={i} className="whitespace-pre-line">
                    {para}
                  </p>
                ))}
              </div>
            </section>

            <section className="print-avoid-break">
              <h2 className="eyebrow">Scope & deliverables</h2>
              <table className="mt-3 w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                    <th className="py-2 pr-4 font-medium">Deliverable</th>
                    <th className="py-2 pl-2 text-right font-medium">Hours</th>
                    <th className="py-2 pl-2 text-right font-medium">Rate</th>
                    <th className="py-2 pl-2 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {p.deliverables.map((d) => (
                    <tr key={d.id} className="align-top">
                      <td className="py-3 pr-4">
                        <div className="font-medium text-zinc-900">{d.title}</div>
                        {d.description && <div className="mt-0.5 text-[13px] text-zinc-500">{d.description}</div>}
                      </td>
                      <td className="py-3 pl-2 text-right tabular-nums text-zinc-700">{Number(d.hours)}</td>
                      <td className="py-3 pl-2 text-right tabular-nums text-zinc-700">{formatUSD(d.rate)}</td>
                      <td className="py-3 pl-2 text-right font-medium tabular-nums">{formatUSD(d.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <dl className="ml-auto mt-4 w-full max-w-xs space-y-1.5 text-sm">
                <TotalRow label="Subtotal" value={formatUSD(p.subtotal)} />
                {!p.discountAmount.isZero() && <TotalRow label="Discount" value={`− ${formatUSD(p.discountAmount)}`} />}
                {!p.taxRate.isZero() && <TotalRow label={`Tax (${Number(p.taxRate)}%)`} value={formatUSD(p.taxAmount)} />}
                <div className="flex justify-between border-t border-zinc-900 pt-2 text-base font-semibold text-zinc-900">
                  <dt>Total (USD)</dt>
                  <dd className="tabular-nums" data-testid="grand-total">
                    {formatUSD(p.grandTotal)}
                  </dd>
                </div>
              </dl>
            </section>

            {p.milestones.length > 0 && (
              <section className="print-avoid-break">
                <h2 className="eyebrow">Payment schedule</h2>
                <ol className="mt-3 divide-y divide-zinc-100 rounded-lg border border-zinc-200">
                  {p.milestones.map((m, i) => (
                    <li key={m.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                      <div className="flex items-center gap-3">
                        <span className="grid size-6 place-items-center rounded-full bg-zinc-100 text-xs font-medium text-zinc-600">
                          {i + 1}
                        </span>
                        <div>
                          <div className="font-medium text-zinc-900">{m.title}</div>
                          {m.dueDate && <div className="text-xs text-zinc-500">Due {formatDate(m.dueDate)}</div>}
                        </div>
                      </div>
                      <div className="font-medium tabular-nums">{formatUSD(m.amount)}</div>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <section className="print-avoid-break">
              <h2 className="eyebrow">Payment terms</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-zinc-700">{p.paymentTerms}</p>
            </section>

            {/* Acceptance */}
            <section className="print-avoid-break border-t border-zinc-200 pt-8" id="acceptance">
              <h2 className="eyebrow">Acceptance</h2>
              {approved ? (
                <SignedReceipt
                  signerName={p.signerName}
                  signerTitle={p.signerTitle}
                  signedAt={p.signedAt?.toISOString() ?? null}
                  receiptId={p.receiptId}
                  total={formatUSD(p.grandTotal)}
                />
              ) : (
                <>
                  <div className="mt-6 hidden grid-cols-2 gap-x-10 gap-y-8 text-xs text-zinc-500 print:grid">
                    {["Signature", "Date", "Full name", "Title"].map((l) => (
                      <div key={l} className="border-t border-zinc-400 pt-1">
                        {l}
                      </div>
                    ))}
                  </div>
                  <ClientActions
                  slug={p.slug}
                  clientName={p.clientName}
                  grandTotal={formatUSD(p.grandTotal)}
                  status={p.status}
                  />
                </>
              )}
            </section>
          </div>
        </article>
        <p className="mt-6 text-center text-xs text-zinc-400 print:hidden">Powered by ClauseDrop</p>
      </div>
    </div>
  );
}

function Meta({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className={`mt-0.5 font-medium text-zinc-900 ${mono ? "font-mono text-[13px]" : ""}`}>{value}</dd>
    </div>
  );
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-zinc-600">
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
