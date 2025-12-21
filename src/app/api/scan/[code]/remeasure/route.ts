import { NextRequest, NextResponse } from "next/server";
import { getSession, remeasure } from "@/lib/store";

export const runtime = "edge";
export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: { code: string } }
) {
  const session = getSession(params.code);
  if (!session) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (session.replaying) return NextResponse.json({ error: "scan still streaming" }, { status: 409 });
  remeasure(session);
  return NextResponse.json({ ok: true, wave: 2 });
}
