import { AuditActor } from "@prisma/client";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { handleRouteError, jsonError, readJson } from "@/lib/http";
import { findOwnedProposal, serializeProposal, updateProposal } from "@/lib/proposals";
import { updateProposalSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const user = await getSessionUser();
  if (!user) return jsonError(401, "UNAUTHORIZED", "Sign in required.");
  try {
    const { id } = await params;
    return NextResponse.json({ proposal: serializeProposal(await findOwnedProposal(user.id, id)) });
  } catch (err) {
    return handleRouteError(err);
  }
}

/** Human-in-the-loop edit / publish. 403 once APPROVED. */
export async function PATCH(req: Request, { params }: Ctx) {
  const user = await getSessionUser();
  if (!user) return jsonError(401, "UNAUTHORIZED", "Sign in required.");
  try {
    const { id } = await params;
    const input = updateProposalSchema.parse(await readJson(req));
    const { proposal, warnings, changed } = await updateProposal(user.id, id, input, AuditActor.USER);
    return NextResponse.json({ proposal: serializeProposal(proposal), warnings, changed });
  } catch (err) {
    return handleRouteError(err);
  }
}
