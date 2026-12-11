"use client";

import type { AuditActor } from "@prisma/client";
import {
  Bot,
  CheckCircle2,
  ExternalLink,
  Eye,
  Link2,
  Loader2,
  Lock,
  MessageSquareWarning,
  PenLine,
  Plus,
  Save,
  Scale,
  Send,
  Settings,
  Trash2,
  User,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CopyButton, copyText } from "@/components/copy-button";
import { StatusBadge, formatDate } from "@/components/ui";
import { allocateCents, centsToInput, fmtCents, toCents, totalsCents } from "@/lib/client-money";
import type { SerializedProposal } from "@/lib/proposals";

interface EventRow {
  id: string;
  actor: AuditActor;
  action: string;
  summary: string;
  createdAt: string;
}
interface RevisionRow {
  id: string;
  authorName: string | null;
  note: string;
  createdAt: string;
  resolved: boolean;
}

type Line = { key: string; title: string; description: string; hours: string; rate: string };
type Ms = { key: string; title: string; dueDate: string; amount: string };

let keySeq = 0;
const k = () => `k${++keySeq}`;

function initialForm(p: SerializedProposal) {
  return {
    clientName: p.clientName,
    clientEmail: p.clientEmail,
    projectTitle: p.projectTitle,
    executiveSummary: p.executiveSummary,
    paymentTerms: p.paymentTerms,
    validUntil: p.validUntil ?? "",
    taxRate: String(Number(p.taxRate)),
    discountAmount: p.discountAmount,
    deliverables: p.deliverables.map<Line>((d) => ({
      key: d.id,
      title: d.title,
      description: d.description,
      hours: String(Number(d.hours)),
      rate: d.rate,
    })),
    milestones: p.milestones.map<Ms>((m) => ({ key: m.id, title: m.title, dueDate: m.dueDate ?? "", amount: m.amount })),
  };
}
type Form = ReturnType<typeof initialForm>;

export function ProposalEditor({
  proposal,
  publicUrl,
  events,
  revisions,
}: {
  proposal: SerializedProposal;
  publicUrl: string;
  events: EventRow[];
  revisions: RevisionRow[];
}) {
  const router = useRouter();
  const initial = useMemo(() => initialForm(proposal), [proposal]);
  const [form, setForm] = useState<Form>(initial);
  // After a save, router.refresh() delivers fresh server data: adopt it as the new baseline
  // (the editor stays mounted so the success message survives the refresh).
  const [baseline, setBaseline] = useState(proposal.updatedAt);
  if (baseline !== proposal.updatedAt) {
    setBaseline(proposal.updatedAt);
    setForm(initial);
  }
  const [busy, setBusy] = useState<null | "save" | "publish">(null);
  const [flash, setFlash] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const locked = proposal.status === "APPROVED";
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const totals = totalsCents(form.deliverables, form.taxRate, form.discountAmount);
  const scheduleCents = form.milestones.reduce((a, m) => a + toCents(m.amount), 0);
  const scheduleOff = form.milestones.length > 0 && scheduleCents !== totals.grandTotal;
  const openRevisions = revisions.filter((r) => !r.resolved);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setLine = (i: number, patch: Partial<Line>) =>
    set("deliverables", form.deliverables.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const setMs = (i: number, patch: Partial<Ms>) =>
    set("milestones", form.milestones.map((m, j) => (j === i ? { ...m, ...patch } : m)));

  function rebalance() {
    const weights = form.milestones.map((m) => toCents(m.amount));
    const amounts = allocateCents(totals.grandTotal, weights);
    set("milestones", form.milestones.map((m, i) => ({ ...m, amount: centsToInput(amounts[i]) })));
  }

  async function save(publish: boolean) {
    setBusy(publish ? "publish" : "save");
    setFlash(null);
    try {
      const body = {
        clientName: form.clientName,
        clientEmail: form.clientEmail,
        projectTitle: form.projectTitle,
        executiveSummary: form.executiveSummary,
        paymentTerms: form.paymentTerms,
        validUntil: form.validUntil || null,
        taxRate: form.taxRate || "0",
        discountAmount: form.discountAmount || "0",
        deliverables: form.deliverables.map(({ title, description, hours, rate }) => ({ title, description, hours, rate })),
        milestones: form.milestones.map(({ title, dueDate, amount }) => ({
          title,
          dueDate: dueDate || null,
          amount: amount || "0",
        })),
        ...(publish ? { status: "SENT" } : {}),
      };
      const res = await fetch(`/api/proposals/${proposal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFlash({ kind: "error", text: data?.error?.message ?? `Save failed (${res.status})` });
        if (res.status === 403) router.refresh();
        return;
      }
      const warn = data?.warnings?.length ? ` Note: ${data.warnings.join(" ")}` : "";
      setFlash({
        kind: "ok",
        text: (publish ? "Published — the client can now review and sign." : "Changes saved.") + warn,
      });
      router.refresh();
      if (publish) {
        // Background copy: never block the UI on the clipboard.
        copyText(publicUrl).then((ok) =>
          ok && setFlash({ kind: "ok", text: "Published — client link copied to clipboard." + warn }),
        );
      }
    } catch {
      setFlash({ kind: "error", text: "Network error — changes not saved." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <StatusBadge status={proposal.status} />
            <span className="font-mono text-xs text-zinc-400">/p/{proposal.slug}</span>
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">{proposal.projectTitle}</h1>
          <p className="text-sm text-zinc-500">{proposal.clientName}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={publicUrl} label="Copy public client link" className="btn-secondary" />
          <a href={publicUrl} target="_blank" rel="noreferrer" className="btn-secondary">
            <ExternalLink className="size-4" /> Client view
          </a>
          {!locked && (
            <>
              <button className="btn-secondary" disabled={!dirty || !!busy} onClick={() => save(false)}>
                {busy === "save" ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                Save draft
              </button>
              <button className="btn-brand" disabled={!!busy} onClick={() => save(true)} data-testid="publish">
                {busy === "publish" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                {proposal.status === "DRAFT" ? "Publish / Mark Sent" : "Re-publish to client"}
              </button>
            </>
          )}
        </div>
      </div>

      {flash && (
        <div
          role="status"
          className={`rounded-lg px-4 py-2.5 text-sm ${
            flash.kind === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"
          }`}
        >
          {flash.text}
        </div>
      )}

      {locked && (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4" data-testid="locked-banner">
          <Lock className="mt-0.5 size-5 text-emerald-700" />
          <div className="text-sm text-emerald-900">
            <div className="font-semibold">Approved &amp; Locked</div>
            <div className="mt-0.5">
              Signed by <b>{proposal.signerName}</b> ({proposal.signerTitle}) on {formatDate(proposal.signedAt, true)} ·
              Receipt <span className="font-mono">{proposal.receiptId}</span>. Pricing and scope are immutable.
            </div>
          </div>
        </div>
      )}

      {openRevisions.length > 0 && !locked && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <MessageSquareWarning className="size-4" /> Client requested changes
          </div>
          <ul className="mt-2 space-y-2">
            {openRevisions.map((r) => (
              <li key={r.id} className="rounded-lg bg-white/70 p-3 text-sm text-zinc-800 ring-1 ring-amber-200">
                <p className="whitespace-pre-wrap">“{r.note}”</p>
                <p className="mt-1 text-xs text-zinc-500">
                  {r.authorName || "Client"} · {formatDate(r.createdAt, true)}
                </p>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-amber-900">
            Ask Claude:
            <code className="rounded bg-white px-2 py-1 font-mono ring-1 ring-amber-200">
              Update ClauseDrop proposal {proposal.slug} based on the client feedback
            </code>
            <CopyButton text={`Update ClauseDrop proposal ${proposal.slug} based on the client feedback, then re-publish it.`} />
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <fieldset disabled={locked || !!busy} className="min-w-0 space-y-6">
          {/* Client & project */}
          <Section title="Client & project">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Project title" className="sm:col-span-2">
                <input className="input" value={form.projectTitle} onChange={(e) => set("projectTitle", e.target.value)} />
              </Field>
              <Field label="Client name">
                <input className="input" value={form.clientName} onChange={(e) => set("clientName", e.target.value)} />
              </Field>
              <Field label="Client email">
                <input
                  className="input"
                  type="email"
                  value={form.clientEmail}
                  onChange={(e) => set("clientEmail", e.target.value)}
                />
              </Field>
              <Field label="Valid until">
                <input
                  className="input"
                  type="date"
                  value={form.validUntil}
                  onChange={(e) => set("validUntil", e.target.value)}
                />
              </Field>
            </div>
          </Section>

          <Section title="Executive summary">
            <textarea
              className="input min-h-40 leading-relaxed"
              value={form.executiveSummary}
              onChange={(e) => set("executiveSummary", e.target.value)}
              aria-label="Executive summary"
            />
          </Section>

          {/* Deliverables */}
          <Section
            title="Scope & deliverables"
            action={
              !locked && (
                <button
                  type="button"
                  className="btn-ghost px-2 py-1 text-xs"
                  onClick={() =>
                    set("deliverables", [
                      ...form.deliverables,
                      { key: k(), title: "", description: "", hours: "1", rate: form.deliverables.at(-1)?.rate ?? "150" },
                    ])
                  }
                >
                  <Plus className="size-3.5" /> Add deliverable
                </button>
              )
            }
          >
            <div className="space-y-3">
              {form.deliverables.map((l, i) => (
                <div key={l.key} className="rounded-lg border border-zinc-200 p-3" data-testid="deliverable-row">
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_90px_110px_110px_auto] sm:items-end">
                    <Field label="Deliverable">
                      <input className="input" value={l.title} onChange={(e) => setLine(i, { title: e.target.value })} />
                    </Field>
                    <Field label="Hours">
                      <input
                        className="input tabular-nums"
                        inputMode="decimal"
                        value={l.hours}
                        onChange={(e) => setLine(i, { hours: e.target.value })}
                        aria-label={`Hours for ${l.title || "deliverable"}`}
                      />
                    </Field>
                    <Field label="Rate ($/hr)">
                      <input
                        className="input tabular-nums"
                        inputMode="decimal"
                        value={l.rate}
                        onChange={(e) => setLine(i, { rate: e.target.value })}
                        aria-label={`Rate for ${l.title || "deliverable"}`}
                      />
                    </Field>
                    <div>
                      <span className="label">Line total</span>
                      <div className="py-2 text-right text-sm font-medium tabular-nums">{fmtCents(totals.lineTotals[i])}</div>
                    </div>
                    {!locked && (
                      <button
                        type="button"
                        className="btn-ghost mb-0.5 px-2 text-zinc-400 hover:text-red-600"
                        disabled={form.deliverables.length <= 1}
                        onClick={() => set("deliverables", form.deliverables.filter((_, j) => j !== i))}
                        aria-label="Remove deliverable"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                  <textarea
                    className="input mt-2 min-h-16 text-[13px]"
                    placeholder="Description / acceptance criteria"
                    value={l.description}
                    onChange={(e) => setLine(i, { description: e.target.value })}
                  />
                </div>
              ))}
            </div>
          </Section>

          {/* Pricing */}
          <Section title="Pricing">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Tax rate (%)">
                <input
                  className="input tabular-nums"
                  inputMode="decimal"
                  value={form.taxRate}
                  onChange={(e) => set("taxRate", e.target.value)}
                />
              </Field>
              <Field label="Discount ($, before tax)">
                <input
                  className="input tabular-nums"
                  inputMode="decimal"
                  value={form.discountAmount}
                  onChange={(e) => set("discountAmount", e.target.value)}
                />
              </Field>
            </div>
          </Section>

          {/* Milestones */}
          <Section
            title="Payment schedule"
            action={
              !locked && (
                <div className="flex gap-1">
                  <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={rebalance}>
                    <Scale className="size-3.5" /> Balance to total
                  </button>
                  <button
                    type="button"
                    className="btn-ghost px-2 py-1 text-xs"
                    onClick={() =>
                      set("milestones", [...form.milestones, { key: k(), title: "New milestone", dueDate: "", amount: "0" }])
                    }
                  >
                    <Plus className="size-3.5" /> Add milestone
                  </button>
                </div>
              )
            }
          >
            <div className="space-y-2">
              {form.milestones.map((m, i) => (
                <div key={m.key} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_150px_130px_auto] sm:items-center">
                  <input
                    className="input"
                    value={m.title}
                    onChange={(e) => setMs(i, { title: e.target.value })}
                    aria-label="Milestone title"
                  />
                  <input
                    className="input"
                    type="date"
                    value={m.dueDate}
                    onChange={(e) => setMs(i, { dueDate: e.target.value })}
                    aria-label="Milestone due date"
                  />
                  <input
                    className="input text-right tabular-nums"
                    inputMode="decimal"
                    value={m.amount}
                    onChange={(e) => setMs(i, { amount: e.target.value })}
                    aria-label="Milestone amount"
                  />
                  {!locked && (
                    <button
                      type="button"
                      className="btn-ghost px-2 text-zinc-400 hover:text-red-600"
                      onClick={() => set("milestones", form.milestones.filter((_, j) => j !== i))}
                      aria-label="Remove milestone"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              ))}
              <div
                className={`flex justify-between rounded-lg px-3 py-2 text-xs ${
                  scheduleOff ? "bg-amber-50 text-amber-800" : "bg-zinc-50 text-zinc-500"
                }`}
              >
                <span>{scheduleOff ? "Schedule doesn't match the grand total — use “Balance to total”." : "Schedule matches grand total."}</span>
                <span className="tabular-nums">
                  {fmtCents(scheduleCents)} / {fmtCents(totals.grandTotal)}
                </span>
              </div>
            </div>
          </Section>

          <Section title="Payment terms">
            <textarea
              className="input min-h-20"
              value={form.paymentTerms}
              onChange={(e) => set("paymentTerms", e.target.value)}
              aria-label="Payment terms"
            />
          </Section>
        </fieldset>

        {/* Sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="card p-4">
            <div className="eyebrow">Live total</div>
            <dl className="mt-3 space-y-1.5 text-sm">
              <Row label="Subtotal" value={fmtCents(totals.subtotal)} />
              <Row label="Discount" value={`− ${fmtCents(totals.discount)}`} />
              <Row label={`Tax (${Number(form.taxRate) || 0}%)`} value={fmtCents(totals.tax)} />
              <div className="flex justify-between border-t border-zinc-200 pt-2 text-base font-semibold">
                <dt>Grand total</dt>
                <dd className="tabular-nums" data-testid="grand-total">
                  {fmtCents(totals.grandTotal)}
                </dd>
              </div>
            </dl>
            {dirty && !locked && <p className="mt-3 text-xs text-amber-700">Unsaved changes</p>}
          </div>

          <div className="card p-4 text-sm">
            <div className="eyebrow">Engagement</div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs text-zinc-500">Views</div>
                <div className="text-lg font-semibold tabular-nums">{proposal.viewCount}</div>
              </div>
              <div>
                <div className="text-xs text-zinc-500">Last viewed</div>
                <div className="text-sm font-medium">{formatDate(proposal.lastViewedAt)}</div>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-zinc-50 p-2">
              <Link2 className="size-3.5 shrink-0 text-zinc-400" />
              <span className="truncate font-mono text-xs text-zinc-600">{publicUrl}</span>
            </div>
          </div>

          <div className="card p-4">
            <div className="eyebrow">Activity</div>
            <ol className="mt-3 space-y-3" data-testid="audit-log">
              {events.map((e) => (
                <li key={e.id} className="flex gap-2.5 text-sm">
                  <ActorIcon actor={e.actor} action={e.action} />
                  <div className="min-w-0">
                    <p className="text-zinc-800">{e.summary}</p>
                    <p className="text-xs text-zinc-400">
                      {ACTOR_LABEL[e.actor]} · {formatDate(e.createdAt, true)}
                    </p>
                  </div>
                </li>
              ))}
              {events.length === 0 && <li className="text-sm text-zinc-500">No activity yet.</li>}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}

const ACTOR_LABEL: Record<AuditActor, string> = {
  CLAUDE_MCP: "Claude via MCP",
  USER: "You",
  CLIENT: "Client",
  SYSTEM: "System",
};

function ActorIcon({ actor, action }: { actor: AuditActor; action: string }) {
  const base = "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full";
  if (actor === "CLAUDE_MCP")
    return (
      <span className={`${base} bg-brand-50 text-brand-600`}>
        <Bot className="size-3.5" />
      </span>
    );
  if (actor === "USER")
    return (
      <span className={`${base} bg-zinc-100 text-zinc-600`}>
        <User className="size-3.5" />
      </span>
    );
  if (actor === "CLIENT") {
    const Icon = action === "CLIENT_SIGNED" ? CheckCircle2 : action === "CLIENT_VIEWED" ? Eye : PenLine;
    const tone = action === "CLIENT_SIGNED" ? "bg-emerald-50 text-emerald-600" : "bg-sky-50 text-sky-600";
    return (
      <span className={`${base} ${tone}`}>
        <Icon className="size-3.5" />
      </span>
    );
  }
  return (
    <span className={`${base} bg-zinc-100 text-zinc-500`}>
      <Settings className="size-3.5" />
    </span>
  );
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Field({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-zinc-600">
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
