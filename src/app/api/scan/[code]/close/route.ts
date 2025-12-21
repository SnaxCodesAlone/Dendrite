import { NextRequest, NextResponse } from "next/server";
import { closeRoom, DEMO_CODE } from "@/lib/store";

export const runtime = "edge";
export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: { code: string } }
) {
  if (params.code === DEMO_CODE) {
    return NextResponse.json(
      { error: "the live demo can't be closed — use replay instead" },
      { status: 409 }
    );
  }
  const ok = closeRoom(params.code);
  if (!ok) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ ok: true, closed: params.code });
}
