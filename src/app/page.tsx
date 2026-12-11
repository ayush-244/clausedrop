import { ArrowRight, Bot, FilePenLine, PenLine, Send } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/ui";

const steps = [
  { icon: Bot, title: "Claude drafts", body: "Ask Claude for a proposal. It calls ClauseDrop over MCP and saves a priced draft." },
  { icon: FilePenLine, title: "You refine", body: "Edit scope, hours, rates, tax and milestones. Totals recalculate as you type." },
  { icon: Send, title: "Client reviews", body: "Share one clean link. No login, print-ready, with view tracking." },
  { icon: PenLine, title: "Client signs", body: "One-click e-signature with a receipt. Pricing locks the moment they approve." },
];

export default function Home() {
  return (
    <main className="min-h-screen">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
        <Logo href="/" />
        <Link href="/login" className="btn-secondary">
          Sign in
        </Link>
      </header>
      <section className="mx-auto max-w-5xl px-6 pb-20 pt-16">
        <p className="eyebrow text-brand-600">Proposals · Scopes of work · E-sign</p>
        <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-zinc-900 sm:text-5xl">
          Claude drafts the proposal. ClauseDrop gets it signed.
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-zinc-600">
          Connect Claude to ClauseDrop&apos;s MCP server. Claude writes the scope and pricing; you review it,
          publish one link, and your client approves it with a timestamped receipt.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/login" className="btn-primary px-4 py-2.5">
            Open the demo workspace <ArrowRight className="size-4" />
          </Link>
          <Link href="/p/northstar-revops-q1" className="btn-secondary px-4 py-2.5">
            See a client proposal
          </Link>
        </div>
        <div className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <div key={s.title} className="card p-5">
              <div className="flex items-center gap-2 text-sm font-medium text-zinc-900">
                <span className="grid size-7 place-items-center rounded-md bg-brand-50 text-brand-600">
                  <s.icon className="size-4" />
                </span>
                <span className="text-zinc-400">{i + 1}.</span> {s.title}
              </div>
              <p className="mt-3 text-sm text-zinc-600">{s.body}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
