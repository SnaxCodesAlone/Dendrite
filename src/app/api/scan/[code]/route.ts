import { NextRequest, NextResponse } from "next/server";
import { joinInfo } from "@/lib/store";

export const runtime = "edge";
export const dynamic = "force-dynamic";

/** Room preflight — includes the exact student-facing items so the join
 * page renders whatever kit the teacher built, not a hardcoded bank. */
export async function GET(
  req: NextRequest,
  { params }: { params: { code: string } }
) {
  const snap = joinInfo(params.code);
  if (!snap) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(snap);
}
