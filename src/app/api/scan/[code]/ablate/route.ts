import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/store";

export const runtime = "edge";
export const dynamic = "force-dynamic";

const AblateBody = z.object({ enabled: z.boolean() });

/**
 * CORE-ONLY MODE switch — the deterministic depth control. `enabled: false`
 * ablates the class-level diagnostic layer (no storms, no intervention
 * plans: raw scores only, which proves exactly what that layer buys);
 * `enabled: true` restores it and everything re-materializes from the
 * evidence the pipeline kept collecting.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: { code: string } }
) {
  const session = getSession(params.code);
  if (!session) return NextResponse.json({ error: "not found" }, { status: 404 });
  // an unparseable body must never silently toggle — 400, not default-off
  const parsed = AblateBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "expected { enabled: boolean }" }, { status: 400 });
  }
  session.maestro.setAblated(!parsed.data.enabled);
  return NextResponse.json({ ok: true, ablated: session.ablated });
}
