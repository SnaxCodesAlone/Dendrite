import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Mission run · DENDRITE",
};

// Cloudflare Workers (@cloudflare/next-on-pages): the mission run renders on the edge
export const runtime = "edge";

/**
 * Student-side shell for the mission run — vignette atmosphere plus a
 * minimal nav: DENDRITE wordmark left, live room-code chip right. The
 * page owns the phases; this frame stays put for all of them.
 */
export default function JoinCodeLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { code: string };
}) {
  const code = decodeURIComponent(params.code ?? "").toUpperCase();
  return (
    <div className="relative min-h-[100svh] flex flex-col bg-void text-ink overflow-x-clip">
      {/* atmosphere — indigo glows, dotted grid, grain, vignette. Pure CSS. */}
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(820px 520px at 78% -12%, rgba(99,102,241,0.14), transparent 62%)," +
              "radial-gradient(700px 460px at -14% 30%, rgba(139,92,246,0.10), transparent 60%)," +
              "radial-gradient(760px 500px at 55% 118%, rgba(34,211,238,0.06), transparent 62%)",
          }}
        />
        <div
          className="absolute inset-0 dotted-bg opacity-60"
          style={{
            maskImage:
              "radial-gradient(ellipse 92% 74% at 50% 36%, black 30%, transparent 76%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 92% 74% at 50% 36%, black 30%, transparent 76%)",
          }}
        />
        <div className="absolute inset-0 noise" />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 120% 90% at 50% 42%, transparent 56%, rgba(2,4,10,0.62) 100%)",
          }}
        />
      </div>

      {/* minimal nav — wordmark + the room code chip */}
      <header className="relative z-10 flex items-center justify-between px-5 sm:px-8 py-4">
        <Link
          href="/"
          className="mono text-[12px] font-medium tracking-[0.22em] py-2 hover:text-cyan-300 transition-colors"
        >
          DENDRITE
        </Link>
        <span className="glass hud-corners inline-flex items-center gap-2.5 rounded-md px-3.5 py-2">
          <span
            className="inline-block h-1.5 w-1.5 rounded-full bg-lime-400 shadow-[0_0_8px_rgba(163,230,53,0.8)] animate-tick"
            aria-hidden="true"
          />
          <span className="mono text-[12px] font-medium tracking-[0.28em] text-ink">
            {code}
          </span>
        </span>
      </header>

      <div className="relative z-10 flex-1 flex flex-col">{children}</div>
    </div>
  );
}
