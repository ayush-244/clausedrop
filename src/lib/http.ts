import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { DomainError } from "./proposals";

export function jsonError(status: number, code: string, message: string, details?: unknown) {
  return NextResponse.json({ error: { code, message, ...(details ? { details } : {}) } }, { status });
}

/** Map thrown errors from the domain/validation layers to HTTP responses. */
export function handleRouteError(err: unknown) {
  if (err instanceof DomainError) return jsonError(err.status, err.code, err.message);
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return jsonError(
      400,
      "VALIDATION_ERROR",
      first ? `${first.path.join(".") || "input"}: ${first.message}` : "Invalid input",
      err.issues,
    );
  }
  console.error("[api] unexpected error", err);
  return jsonError(500, "INTERNAL_ERROR", "Unexpected server error");
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return {};
  }
}
