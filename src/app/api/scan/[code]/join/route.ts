import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { joinLive, getSession } from "@/lib/store";
import { MISCONCEPTION_BY_ID } from "@/lib/data/taxonomy";
import { kitMcById } from "@/lib/data/kits";

const JoinBody = z.object({
  name: z.string().trim().min(2).max(24),
  answers: z.record(z.string(), z.string().max(500)),
});

export const runtime = "edge";
export const dynamic = "force-dynamic";

const g = globalThis as unknown as { __dendriteJoinHits?: Map<string, number[]> };
const joinHits = g.__dendriteJoinHits ?? (g.__dendriteJoinHits = new Map<string, number[]>());

export async function POST(
  req: NextRequest,
  { params }: { params: { code: string } }
) {
  // per-IP throttle: 8 joins per minute keeps the demo a classroom, not a target
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const recent = (joinHits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 8) {
    return NextResponse.json(
      { error: "too many joins from this device — slow down" },
      { status: 429 }
    );
  }
  recent.push(now);
  joinHits.set(ip, recent);

  const parsed = JoinBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid submission" }, { status: 400 });
  }
  // only item ids from THIS room's kit pass through — unknown keys are dropped, never crash
  const session = getSession(params.code);
  if (!session) return NextResponse.json({ error: "scan not found" }, { status: 404 });
  const kit = session.kit;
  const known = new Set(kit.items.map((i) => i.id));
  const answers: Record<string, string> = {};
  for (const [k, v] of Object.entries(parsed.data.answers)) {
    if (known.has(k)) answers[k] = v;
  }
  const result = await joinLive(params.code, parsed.data.name, answers);
  if (!result) return NextResponse.json({ error: "scan not found" }, { status: 404 });
  if ("error" in result) {
    return NextResponse.json(
      { error: "the room is full — try again later" },
      { status: 429 }
    );
  }

  const MC = kitMcById(kit);
  const rec = result.record!;
  const observed = Object.entries(rec.mastery).filter(([, v]) => v.observations > 0);
  const strongest = observed
    .filter(([, v]) => v.pLearned >= 0.6)
    .sort((a, b) => b[1].pLearned - a[1].pLearned)[0];
  const weakest = observed
    .sort((a, b) => a[1].pLearned - b[1].pLearned)[0];
  const topMc = Object.entries(rec.misconceptions).sort((a, b) => b[1] - a[1])[0];
  const mc = topMc ? MC[topMc[0]] ?? MISCONCEPTION_BY_ID[topMc[0]] : null;

  return NextResponse.json({
    id: result.id,
    name: rec.name,
    correct: rec.results.filter((r) => r.score >= 0.5).length,
    total: rec.results.length,
    strongest: strongest ? kit.skills.find((s) => s.id === strongest[0])?.name : null,
    weakest: weakest ? kit.skills.find((s) => s.id === weakest[0])?.name : null,
    diagnosis: mc
      ? {
          name: mc.name,
          short: mc.short,
          description: mc.description,
          quote:
            rec.results.find((r) => r.diagnosis?.misconceptionId === mc.id)?.quote ?? "",
        }
      : null,
    misconceptions: rec.misconceptions,
    undetected: rec.undetected.length, // count — the page compares it numerically
  });
}
