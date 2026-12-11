import type { ProposalStatus } from "@prisma/client";
import { FileSignature } from "lucide-react";
import Link from "next/link";

const STATUS: Record<ProposalStatus, { label: string; className: string; dot: string }> = {
  DRAFT: { label: "Draft", className: "bg-zinc-100 text-zinc-700 ring-zinc-200", dot: "bg-zinc-400" },
  SENT: { label: "Sent", className: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500" },
  CHANGES_REQUESTED: {
    label: "Changes requested",
    className: "bg-amber-50 text-amber-800 ring-amber-200",
    dot: "bg-amber-500",
  },
  APPROVED: { label: "Approved", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
};

export function StatusBadge({ status }: { status: ProposalStatus }) {
  const s = STATUS[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${s.className}`}
    >
      <span className={`size-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

export function Logo({ href = "/dashboard" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-semibold tracking-tight text-zinc-900">
      <span className="grid size-7 place-items-center rounded-lg bg-zinc-900 text-white">
        <FileSignature className="size-4" />
      </span>
      ClauseDrop
    </Link>
  );
}

export function formatDate(d: Date | string | null | undefined, withTime = false) {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
    timeZone: "UTC",
  }) + (withTime ? " UTC" : "");
}

export function timeAgo(d: Date | string | null | undefined) {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  const s = Math.round((Date.now() - date.getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(date);
}
