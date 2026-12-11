import { NextResponse } from "next/server";
import { clientIp, hashIp } from "@/lib/auth";
import { handleRouteError, readJson } from "@/lib/http";
import { signProposal } from "@/lib/proposals";
import { signSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public client e-signature. Atomic: 403 if already APPROVED, 409 if still a DRAFT. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const input = signSchema.parse(await readJson(req));
    const receipt = await signProposal(slug, input, hashIp(clientIp(req.headers)));
    return NextResponse.json({ receipt });
  } catch (err) {
    return handleRouteError(err);
  }
}
