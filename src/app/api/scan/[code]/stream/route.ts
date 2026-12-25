import { NextRequest } from "next/server";
import { getSession, pumpReplay, snapshot } from "@/lib/store";

export const runtime = "edge";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { code: string } }
) {
  const session = getSession(params.code);
  if (!session)
    return new Response("not found", { status: 404 });

  const encoder = new TextEncoder();
  let unsub = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = (obj: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
        } catch {
          /* stream closed */
        }
      };
      // initial snapshot, then live events
      send({ type: "snapshot", payload: snapshot(params.code) });
      const onEvent = (e: unknown) => send({ type: "event", payload: e });
      session.subscribers.add(onEvent);
      unsub = () => session.subscribers.delete(onEvent);

      // an open stream is a live viewer, so it carries the replay timeline:
      // timers scheduled by other requests die with them on serverless
      // runtimes, but this interval is scoped to this in-flight request
      const replayPump = setInterval(() => pumpReplay(session), 1000);

      // periodic snapshot refresh (storms/plans evolve outside event stream)
      const timer = setInterval(() => {
        const snap = snapshot(params.code);
        if (snap) send({ type: "snapshot", payload: snap });
      }, 4000);
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: ping\n\n`));
        } catch {
          /* noop */
        }
      }, 15000);
      const cleanup = () => {
        clearInterval(replayPump);
        clearInterval(timer);
        clearInterval(heartbeat);
        unsub();
      };
      req.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      });
    },
    cancel() {
      unsub();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
