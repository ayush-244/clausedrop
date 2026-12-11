import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { resolveApiKey } from "@/lib/auth";
import { buildMcpServer } from "@/lib/mcp/server";
import { baseUrlFrom } from "@/lib/url";

// Pinned to Node.js: Prisma + the MCP SDK need it, and Edge streaming semantics differ.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, Mcp-Protocol-Version",
};

function jsonRpcError(status: number, code: number, message: string, extra: HeadersInit = {}) {
  return new Response(JSON.stringify({ jsonrpc: "2.0", error: { code, message }, id: null }), {
    status,
    headers: { "Content-Type": "application/json", ...CORS, ...extra },
  });
}

function extractKey(req: Request): string | null {
  const auth = req.headers.get("authorization");
  const bearer = auth?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  return bearer || new URL(req.url).searchParams.get("apiKey");
}

async function authenticate(req: Request) {
  const user = await resolveApiKey(extractKey(req));
  return user;
}

/**
 * Stateless Streamable HTTP: a fresh McpServer + transport per request, JSON responses.
 * This is the shape that survives serverless (no in-memory sessions to lose between invocations).
 */
export async function POST(req: Request) {
  const user = await authenticate(req);
  if (!user) {
    return jsonRpcError(401, -32001, "Unauthorized: missing or invalid ClauseDrop API key.", {
      "WWW-Authenticate": 'Bearer realm="clausedrop-mcp"',
    });
  }

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  const server = buildMcpServer({ userId: user.id, baseUrl: baseUrlFrom(req.headers, req.url) });

  try {
    await server.connect(transport);
    const res = await transport.handleRequest(req);
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  } catch (err) {
    console.error("[mcp] transport error", err);
    return jsonRpcError(500, -32603, "Internal server error");
  }
}

// Stateless server: no standalone SSE stream and no sessions to delete.
async function methodNotAllowed(req: Request) {
  const user = await authenticate(req);
  if (!user) {
    return jsonRpcError(401, -32001, "Unauthorized: missing or invalid ClauseDrop API key.", {
      "WWW-Authenticate": 'Bearer realm="clausedrop-mcp"',
    });
  }
  return jsonRpcError(405, -32000, "Method not allowed. Use POST (stateless Streamable HTTP).", { Allow: "POST" });
}

export const GET = methodNotAllowed;
export const DELETE = methodNotAllowed;

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
