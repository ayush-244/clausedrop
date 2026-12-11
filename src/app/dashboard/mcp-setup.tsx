"use client";

import { CheckCircle2, Loader2, Plug, Settings2, X, XCircle, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import { CopyButton } from "@/components/copy-button";

export const SAMPLE_PROMPT = `Use ClauseDrop to draft a proposal for Acme Health (cto@acmehealth.example): a 6-week rebuild of their patient intake portal. Include discovery, UX design, build, and QA/launch deliverables with realistic hours at $165/hr, 8% tax, a $750 launch discount, and a 40/40/20 payment schedule. Then give me the dashboard edit link and the client link.`;

type TestResult =
  | { state: "idle" }
  | { state: "running" }
  | { state: "ok"; server: string; protocol: string; tools: string[]; ms: number }
  | { state: "error"; message: string };

const MCP_HEADERS = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };

async function rpc(url: string, body: object) {
  const res = await fetch(url, { method: "POST", headers: MCP_HEADERS, body: JSON.stringify(body) });
  const text = await res.text();
  if (!res.ok && res.status !== 202) {
    let msg = `HTTP ${res.status}`;
    try {
      msg += `: ${JSON.parse(text).error.message}`;
    } catch {}
    throw new Error(msg);
  }
  return text ? JSON.parse(text) : null;
}

export function McpSetup({ baseUrl, apiKey }: { baseUrl: string; apiKey: string }) {
  const mcpUrl = `${baseUrl}/api/mcp?apiKey=${apiKey}`;
  const desktopConfig = JSON.stringify(
    {
      mcpServers: {
        clausedrop: {
          command: "npx",
          args: [
            "-y",
            "mcp-remote",
            mcpUrl,
            "--transport",
            "http-only",
            ...(baseUrl.startsWith("http://") ? ["--allow-http"] : []),
          ],
        },
      },
    },
    null,
    2,
  );

  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<TestResult>({ state: "idle" });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function runTest() {
    setResult({ state: "running" });
    const t0 = performance.now();
    try {
      const init = await rpc(mcpUrl, {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "clausedrop-dashboard-test", version: "1.0.0" },
        },
      });
      if (init?.error) throw new Error(init.error.message);
      await rpc(mcpUrl, { jsonrpc: "2.0", method: "notifications/initialized" });
      const list = await rpc(mcpUrl, { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
      if (list?.error) throw new Error(list.error.message);
      setResult({
        state: "ok",
        server: `${init.result.serverInfo.name} v${init.result.serverInfo.version}`,
        protocol: init.result.protocolVersion,
        tools: list.result.tools.map((t: { name: string }) => t.name),
        ms: Math.round(performance.now() - t0),
      });
    } catch (e) {
      setResult({ state: "error", message: e instanceof Error ? e.message : String(e) });
    }
  }

  return (
    <>
      <section className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center" aria-label="Connect Claude">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
            <Plug className="size-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">Connect Claude via Remote MCP</div>
            <div className="mt-1 flex items-center gap-2">
              <code className="truncate rounded-md bg-zinc-100 px-2 py-1 font-mono text-xs text-zinc-700" data-testid="mcp-url">
                {mcpUrl}
              </code>
              <CopyButton text={mcpUrl} label="Copy URL" />
            </div>
            <TestStatus result={result} compact />
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" className="btn-secondary" onClick={runTest} disabled={result.state === "running"}>
            {result.state === "running" ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4" />}
            Test live MCP
          </button>
          <button type="button" className="btn-primary" onClick={() => setOpen(true)}>
            <Settings2 className="size-4" /> Setup guide
          </button>
        </div>
      </section>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-zinc-950/40 p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mcp-setup-title"
          onClick={(e) => e.target === e.currentTarget && setOpen(false)}
        >
          <div className="card w-full max-w-2xl shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <h2 id="mcp-setup-title" className="font-semibold">
                Connect Claude to ClauseDrop
              </h2>
              <button className="btn-ghost px-2" onClick={() => setOpen(false)} aria-label="Close">
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-6 p-5 text-sm">
              <Step n={1} title="Claude.ai (web) — Custom Connector">
                <p className="text-zinc-600">
                  Settings → Connectors → <b>Add custom connector</b>. Name it <i>ClauseDrop</i> and paste this URL:
                </p>
                <Snippet text={mcpUrl} />
              </Step>
              <Step n={2} title="Claude Desktop — claude_desktop_config.json">
                <p className="text-zinc-600">
                  Settings → Developer → <b>Edit Config</b>, merge this in, then restart Claude Desktop (requires Node.js).
                </p>
                <Snippet text={desktopConfig} block />
              </Step>
              <Step n={3} title="Try this prompt in Claude">
                <Snippet text={SAMPLE_PROMPT} block wrap />
              </Step>
              <Step n={4} title="Verify the server">
                <div className="flex items-center gap-3">
                  <button type="button" className="btn-secondary" onClick={runTest} disabled={result.state === "running"}>
                    {result.state === "running" ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4" />}
                    Test live MCP
                  </button>
                  <span className="text-xs text-zinc-500">Runs a real initialize + tools/list against /api/mcp</span>
                </div>
                <TestStatus result={result} />
              </Step>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-zinc-900 text-xs font-semibold text-white">
        {n}
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <h3 className="font-medium">{title}</h3>
        {children}
      </div>
    </div>
  );
}

function Snippet({ text, block, wrap }: { text: string; block?: boolean; wrap?: boolean }) {
  return (
    <div className="relative rounded-lg border border-zinc-200 bg-zinc-50">
      <pre
        className={`overflow-x-auto p-3 pr-24 font-mono text-xs text-zinc-800 ${wrap ? "whitespace-pre-wrap" : ""} ${
          block ? "" : "truncate"
        }`}
      >
        {text}
      </pre>
      <div className="absolute right-2 top-2">
        <CopyButton text={text} />
      </div>
    </div>
  );
}

function TestStatus({ result, compact }: { result: TestResult; compact?: boolean }) {
  if (result.state === "idle" || result.state === "running") return null;
  if (result.state === "error")
    return (
      <p className="mt-2 flex items-center gap-1.5 text-xs text-red-700" role="status">
        <XCircle className="size-3.5" /> MCP check failed — {result.message}
      </p>
    );
  return (
    <div className="mt-2 text-xs text-emerald-700" role="status" data-testid="mcp-test-ok">
      <p className="flex items-center gap-1.5">
        <CheckCircle2 className="size-3.5" />
        Live: {result.server} · protocol {result.protocol} · {result.tools.length} tools · {result.ms} ms
      </p>
      {!compact && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {result.tools.map((t) => (
            <li key={t} className="rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-emerald-800 ring-1 ring-emerald-200">
              {t}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
