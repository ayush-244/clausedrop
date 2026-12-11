"use client";

import type { ProposalStatus } from "@prisma/client";
import { CheckCircle2, Loader2, MessageSquare, PenLine, Printer } from "lucide-react";
import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/ui";
import { SignedReceipt } from "./signed-receipt";

export function PrintButton() {
  return (
    <button type="button" className="btn-secondary" onClick={() => window.print()}>
      <Printer className="size-4" /> Print / Save PDF
    </button>
  );
}

// The portal never calls router.refresh(): every server render counts as a client view,
// so status changes after sign / revise are applied client-side from the API response.
const STATUS_EVENT = "clausedrop:status";
const announce = (status: ProposalStatus) =>
  window.dispatchEvent(new CustomEvent<ProposalStatus>(STATUS_EVENT, { detail: status }));

export function LiveStatusBadge({ initial }: { initial: ProposalStatus }) {
  const [status, setStatus] = useState(initial);
  useEffect(() => {
    const on = (e: Event) => setStatus((e as CustomEvent<ProposalStatus>).detail);
    window.addEventListener(STATUS_EVENT, on);
    return () => window.removeEventListener(STATUS_EVENT, on);
  }, []);
  return <StatusBadge status={status} />;
}

interface Receipt {
  receiptId: string;
  signedAt: string;
  signerName: string;
  signerTitle: string;
}

export function ClientActions({
  slug,
  clientName,
  grandTotal,
  status,
}: {
  slug: string;
  clientName: string;
  grandTotal: string;
  status: ProposalStatus;
}) {
  const [mode, setMode] = useState<"sign" | "revise">("sign");
  const [signerName, setSignerName] = useState("");
  const [signerTitle, setSignerTitle] = useState("");
  const [consent, setConsent] = useState(false);
  const [note, setNote] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revisionSent, setRevisionSent] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  if (status === "DRAFT") {
    return (
      <p className="mt-3 rounded-lg bg-zinc-50 p-4 text-sm text-zinc-600">
        This proposal is a draft. Signing opens once it&apos;s issued.
      </p>
    );
  }

  async function post(path: string, body: object): Promise<Record<string, unknown> | null> {
    setPending(true);
    setError(null);
    try {
      const res = await fetch(`/api/p/${slug}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error?.message ?? `Request failed (${res.status})`);
        return null;
      }
      return data ?? {};
    } catch {
      setError("Network error. Please try again.");
      return null;
    } finally {
      setPending(false);
    }
  }

  if (receipt) {
    return (
      <SignedReceipt
        signerName={receipt.signerName}
        signerTitle={receipt.signerTitle}
        signedAt={receipt.signedAt}
        receiptId={receipt.receiptId}
        total={grandTotal}
      />
    );
  }

  return (
    <div className="mt-3 print:hidden">
      {status === "CHANGES_REQUESTED" && (
        <p className="mb-4 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-800 ring-1 ring-amber-200">
          Revision requested — the team is updating this proposal. You can still approve the current version.
        </p>
      )}

      <div className="mb-4 inline-flex rounded-lg bg-zinc-100 p-1 text-sm" role="tablist">
        <button
          role="tab"
          aria-selected={mode === "sign"}
          className={`rounded-md px-3 py-1.5 font-medium ${mode === "sign" ? "bg-white shadow-sm" : "text-zinc-500"}`}
          onClick={() => setMode("sign")}
        >
          Approve & sign
        </button>
        <button
          role="tab"
          aria-selected={mode === "revise"}
          className={`rounded-md px-3 py-1.5 font-medium ${mode === "revise" ? "bg-white shadow-sm" : "text-zinc-500"}`}
          onClick={() => setMode("revise")}
        >
          Request changes
        </button>
      </div>

      {mode === "sign" ? (
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = await post("sign", { signerName, signerTitle, consent });
            if (data?.receipt) {
              setReceipt(data.receipt as Receipt);
              announce("APPROVED");
            }
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Full name</span>
              <input
                className="input"
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                required
                minLength={2}
                autoComplete="name"
              />
            </label>
            <label className="block">
              <span className="label">Title</span>
              <input
                className="input"
                value={signerTitle}
                onChange={(e) => setSignerTitle(e.target.value)}
                required
                autoComplete="organization-title"
              />
            </label>
          </div>
          <label className="flex items-start gap-2.5 text-sm text-zinc-700">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-zinc-900"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              required
            />
            <span>
              I am authorized to accept this proposal on behalf of <b>{clientName}</b>, I agree to the scope, the total
              of <b>{grandTotal}</b> and the payment terms above, and I consent to sign electronically.
            </span>
          </label>
          {signerName.trim().length > 1 && (
            <div className="rounded-lg border border-dashed border-zinc-300 px-4 py-3">
              <div className="text-xs text-zinc-500">Signature</div>
              <div className="font-serif text-2xl italic text-zinc-900">{signerName}</div>
            </div>
          )}
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <button type="submit" className="btn-primary px-4 py-2.5" disabled={pending || !consent}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <PenLine className="size-4" />}
            Approve & sign · {grandTotal}
          </button>
        </form>
      ) : revisionSent ? (
        <div className="flex items-start gap-2 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800" role="status">
          <CheckCircle2 className="mt-0.5 size-4" />
          Thanks — your feedback was sent. You&apos;ll receive an updated proposal at this same link.
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await post("revision", { note, authorName: authorName || undefined })) {
              setRevisionSent(true);
              announce("CHANGES_REQUESTED");
            }
          }}
        >
          <label className="block">
            <span className="label">What should change?</span>
            <textarea
              className="input min-h-28"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Can we move the dashboards into a phase 2 and bring the total under $7,000?"
              required
              minLength={5}
            />
          </label>
          <label className="block sm:max-w-xs">
            <span className="label">Your name (optional)</span>
            <input className="input" value={authorName} onChange={(e) => setAuthorName(e.target.value)} />
          </label>
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <button type="submit" className="btn-secondary" disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <MessageSquare className="size-4" />}
            Send revision request
          </button>
        </form>
      )}
    </div>
  );
}
