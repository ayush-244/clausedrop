#!/usr/bin/env node
// MCP smoke test using the official SDK client (real initialize → tools/list → tools/call).
// Usage: node scripts/mcp-smoke.mjs <baseUrl> [apiKey] [--create]
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/+$/, "");
const apiKey = process.argv[3] && !process.argv[3].startsWith("--") ? process.argv[3] : "cd_live_volopay_demo_2026";
const doCreate = process.argv.includes("--create");

const client = new Client({ name: "clausedrop-smoke", version: "1.0.0" });
const transport = new StreamableHTTPClientTransport(new URL(`${base}/api/mcp`), {
  requestInit: { headers: { Authorization: `Bearer ${apiKey}` } },
});

await client.connect(transport);
console.log("initialize OK →", client.getServerVersion());
const { tools } = await client.listTools();
console.log("tools/list OK →", tools.map((t) => t.name).join(", "));

const list = await client.callTool({ name: "list_proposals", arguments: { limit: 5 } });
console.log("list_proposals →", list.content[0].text.split("\n")[0]);

if (doCreate) {
  const res = await client.callTool({
    name: "create_proposal",
    arguments: {
      clientName: "Smoke Test Co",
      clientEmail: "smoke@example.com",
      projectTitle: "MCP smoke test proposal",
      executiveSummary: "Created by scripts/mcp-smoke.mjs to verify the MCP pipeline end-to-end.",
      taxRate: 8.25,
      discountAmount: 100,
      deliverables: [
        { title: "Discovery", description: "Kickoff", hours: 10, rate: 150 },
        { title: "Build", description: "Implementation", hours: 12.5, rate: 133.33 },
      ],
    },
  });
  console.log("create_proposal →", res.isError ? "ERROR " : "", res.content[0].text.split("\n")[0]);
}
await client.close();
