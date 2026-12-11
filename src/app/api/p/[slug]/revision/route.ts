import { NextResponse } from "next/server";
import { handleRouteError, readJson } from "@/lib/http";
import { requestRevision } from "@/lib/proposals";
import { revisionSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public client revision request → status CHANGES_REQUESTED. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const input = revisionSchema.parse(await readJson(req));
    const revision = await requestRevision(slug, input);
    return NextResponse.json({ revision: { id: revision.id, createdAt: revision.createdAt.toISOString() } });
  } catch (err) {
    return handleRouteError(err);
  }
}
