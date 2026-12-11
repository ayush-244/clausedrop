import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleRouteError, jsonError, readJson } from "@/lib/http";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession } from "@/lib/session";
import { loginSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const parsed = loginSchema.safeParse(await readJson(req));
    if (!parsed.success) return jsonError(400, "VALIDATION_ERROR", "Enter a valid email and password.");
    const email = parsed.data.email.toLowerCase().trim();

    const user = await prisma.user.findUnique({ where: { email } });
    const ok = user ? await bcrypt.compare(parsed.data.password, user.passwordHash) : false;
    if (!user || !ok) return jsonError(401, "INVALID_CREDENTIALS", "Incorrect email or password.");

    const token = await signSession({ sub: user.id, email: user.email });
    const res = NextResponse.json({ user: { id: user.id, email: user.email, name: user.name } });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
    return res;
  } catch (err) {
    return handleRouteError(err);
  }
}
