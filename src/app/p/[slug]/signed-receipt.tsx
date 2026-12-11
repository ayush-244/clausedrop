import { BadgeCheck, ShieldCheck } from "lucide-react";
import { formatDate } from "@/components/ui";

// Presentational only: rendered by the server for signed proposals, and by the
// client right after signing (no page refresh, so no phantom "view").
export function SignedReceipt({
  signerName,
  signerTitle,
  signedAt,
  receiptId,
  total,
}: {
  signerName: string | null;
  signerTitle: string | null;
  signedAt: string | null;
  receiptId: string | null;
  total: string;
}) {
  return (
    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-5" data-testid="signed-receipt">
      <div className="flex items-center gap-2 font-semibold text-emerald-800">
        <BadgeCheck className="size-5" /> Approved & electronically signed
      </div>
      <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
        <Item label="Signed by" value={`${signerName}, ${signerTitle}`} />
        <Item label="Signed at" value={formatDate(signedAt, true)} />
        <Item label="Receipt ID" value={receiptId ?? "—"} mono />
        <Item label="Accepted total" value={total} />
      </dl>
      <p className="mt-4 flex items-center gap-1.5 text-xs text-emerald-800/80">
        <ShieldCheck className="size-3.5" /> Pricing and scope are locked. Signature recorded with timestamp and hashed
        IP address.
      </p>
    </div>
  );
}

function Item({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className={`mt-0.5 font-medium text-zinc-900 ${mono ? "font-mono text-[13px]" : ""}`}>{value}</dd>
    </div>
  );
}
