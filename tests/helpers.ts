import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { PrismaClient } from "@prisma/client";

export const BASE_URL = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
export const API_KEY = process.env.MCP_API_KEY ?? "cd_live_volopay_demo_2026";
export const DEMO = { email: "demo@clausedrop.io", password: "DemoPass123!" };
export const E2E_TAG = "E2E Test Client";

export const prisma = new PrismaClient();

export async function mcpClient(apiKey = API_KEY) {
  const client = new Client({ name: "clausedrop-e2e", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${BASE_URL}/api/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${apiKey}` } },
  });
  await client.connect(transport);
  return client;
}

type ToolResult = { isError?: boolean; content: { type: string; text: string }[] };

/** Call a tool and parse the JSON payload that follows the headline line. */
export async function callTool<T = Record<string, unknown>>(client: Client, name: string, args: Record<string, unknown>) {
  const res = (await client.callTool({ name, arguments: args })) as ToolResult;
  const text = res.content[0]?.text ?? "";
  const jsonStart = text.indexOf("\n\n");
  const data = (jsonStart >= 0 ? JSON.parse(text.slice(jsonStart + 2)) : null) as T;
  return { isError: !!res.isError, text, data };
}

export async function login(email = DEMO.email, password = DEMO.password) {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const setCookie = res.headers.get("set-cookie") ?? "";
  const cookie = setCookie.split(";")[0];
  return { res, cookie, setCookie };
}

export function json(method: string, path: string, body?: unknown, cookie?: string) {
  return fetch(`${BASE_URL}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
}

export const sampleProposal = (title: string) => ({
  clientName: E2E_TAG,
  clientEmail: "e2e@example.com",
  projectTitle: title,
  executiveSummary: "Automated acceptance-test proposal.",
  taxRate: 8.25,
  discountAmount: 100,
  deliverables: [
    { title: "Discovery", description: "Kickoff & interviews", hours: 10, rate: 150 },
    { title: "Build", description: "Implementation", hours: 12.5, rate: 133.33 },
    { title: "QA", description: "Testing", hours: 3.25, rate: 99.99 },
  ],
  milestones: [
    { title: "Deposit", percent: 33.33 },
    { title: "Mid-point", percent: 33.33 },
    { title: "Final", percent: 33.34 },
  ],
});

export async function cleanupE2E() {
  await prisma.proposal.deleteMany({ where: { clientName: E2E_TAG } });
}
