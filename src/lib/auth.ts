import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash } from "node:crypto";
import { prisma } from "./db";
import { SESSION_COOKIE, verifySession } from "./session";

export async function getSessionUser() {
  const store = await cookies();
  const session = await verifySession(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  return prisma.user.findUnique({
    where: { id: session.sub },
    select: { id: true, email: true, name: true, company: true },
  });
}

/** For server components/pages: redirect to /login when unauthenticated. */
export async function requireUser() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

/** Resolve a raw MCP API key to its owner, or null. Keys are stored only as SHA-256 hashes. */
export async function resolveApiKey(raw: string | null | undefined) {
  if (!raw || raw.length < 8 || raw.length > 200) return null;
  const key = await prisma.apiKey.findUnique({
    where: { keyHash: sha256(raw) },
    include: { user: { select: { id: true, email: true, name: true } } },
  });
  if (!key) return null;
  // Fire-and-forget usage stamp; never block the request on it.
  prisma.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  return key.user;
}

export function hashIp(ip: string) {
  return sha256(`${process.env.AUTH_SECRET ?? ""}:${ip}`);
}

export function clientIp(headers: Headers) {
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    "unknown"
  );
}
