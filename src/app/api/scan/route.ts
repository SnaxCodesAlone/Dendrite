import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resetDemo, DEMO_CODE, createRoom, listRooms } from "@/lib/store";
import { KIT_BY_ID, buildCustomKit, DraftItem } from "@/lib/data/kits";

export const runtime = "edge";
export const dynamic = "force-dynamic";

/** GET — the launcher's room list. */
export async function GET() {
  return NextResponse.json({ rooms: listRooms() });
}

// a teacher-authored item: prompt + exact answer + expected wrong answers
const Distractor = z.object({
  value: z.string().trim().min(1).max(24),
  label: z.string().trim().max(60).optional().default(""),
});

const CustomItem = z.object({
  prompt: z.string().trim().min(3).max(140),
  ask: z.string().trim().max(140).optional(),
  answer: z.string().trim().min(1).max(24),
  distractors: z.array(Distractor).max(4).optional().default([]),
});

const KitBody = z.union([
  z.object({ id: z.enum(["fractions-full", "fractions-pulse", "integers"]) }),
  z.object({
    id: z.literal("custom"),
    name: z.string().trim().max(48).optional().default(""),
    items: z.array(CustomItem).min(2).max(10),
  }),
]);

const CreateBody = z.object({
  className: z.string().trim().min(2).max(48),
  topic: z.string().trim().min(2).max(48),
  seats: z.coerce.number().int().min(10).max(60).optional().default(60),
  kit: KitBody.optional().default({ id: "fractions-full" }),
});

/** A teacher creating rooms by hand is a teacher testing the product —
 *  generous per-IP limit, hard global cap so the demo store can't be flooded. */
const g = globalThis as unknown as { __dendriteCreateHits?: Map<string, number[]> };
const createHits = g.__dendriteCreateHits ?? (g.__dendriteCreateHits = new Map<string, number[]>());
const MAX_TEACHER_ROOMS = 12;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "invalid request body" }, { status: 400 });
  }

  if (body.action === "reset") {
    resetDemo();
    return NextResponse.json({ code: DEMO_CODE, reset: true });
  }

  if (body.action === "create") {
    // strip control chars AND angle brackets first — validate what will actually be stored
    const clean = (s: unknown) =>
      typeof s === "string"
        ? s.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 48)
        : s;
    const parsed = CreateBody.safeParse({
      className: clean(body.className),
      topic: clean(body.topic),
      seats: body.seats ?? 60,
      kit: body.kit ?? { id: "fractions-full" },
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "check the room details — names 2–48 chars, custom kit needs 2–10 valid items" },
        { status: 400 }
      );
    }

    // resolve the kit: curated by id, custom built + validated server-side
    let kit;
    if (parsed.data.kit.id === "custom") {
      const built = buildCustomKit(
        parsed.data.kit.name || "my kit",
        parsed.data.kit.items as DraftItem[]
      );
      if (built.kit.items.length < 2) {
        return NextResponse.json(
          {
            error: `only ${built.kit.items.length} item(s) survived validation — need at least 2 valid items`,
            fieldErrors: built.errors,
          },
          { status: 400 }
        );
      }
      kit = built.kit;
    } else {
      kit = KIT_BY_ID[parsed.data.kit.id];
    }

    // rate-limit accounting AFTER validation — junk requests must not lock a device out
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const now = Date.now();
    const recent = (createHits.get(ip) ?? []).filter((t) => now - t < 3_600_000);
    if (recent.length >= 8) {
      return NextResponse.json(
        { error: "too many rooms from this device — try again later" },
        { status: 429 }
      );
    }

    if (listRooms().filter((r) => !r.isDemo).length >= MAX_TEACHER_ROOMS) {
      return NextResponse.json(
        { error: `room limit reached (${MAX_TEACHER_ROOMS}) — close a scan first` },
        { status: 429 }
      );
    }

    recent.push(now);
    createHits.set(ip, recent);

    const meta = createRoom({
      className: parsed.data.className,
      topic: parsed.data.topic,
      kit,
      seats: parsed.data.seats,
    });
    return NextResponse.json({
      code: meta.code,
      className: meta.className,
      topic: meta.topic,
      kit: { id: kit.id, name: kit.name, itemCount: kit.items.length },
    });
  }

  return NextResponse.json({ error: "unknown action" }, { status: 400 });
}
