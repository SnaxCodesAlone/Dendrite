"use client";

/**
 * The Mission Console — one live scan, staged as a mission-ops deck:
 * command rail on top, crew + vitals in the left rail, the knowledge map
 * center stage under floating HUD telemetry chips, storms + agent feed in
 * the right rail, and dossier / inspector drawers that slide over the
 * stage on demand. Shell owns data (SSE snapshot stream + actions) and
 * composition; panels live in @/components/console/* and own their own
 * presentation.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import type { Snap, SnapEvent } from "@/lib/types/console";
import MapLoader from "@/components/dashboard/MapLoader";

/** the 3D knowledge map — lazy WebGL; MapLoader holds the panel until the chunk lands (A3) */
const Map3D = dynamic(() => import("@/components/dashboard/Map3D"), {
  ssr: false,
  loading: () => <MapLoader />,
});
import BootSequence from "@/components/console/BootSequence";
import CommandPalette from "@/components/console/CommandPalette";
import RoomHeader from "@/components/console/RoomHeader";
import AgentRoster from "@/components/console/AgentRoster";
import MetricsPanel from "@/components/console/MetricsPanel";
import StormCards from "@/components/console/StormCards";
import Dossier from "@/components/console/Dossier";
import LiveFeed from "@/components/console/LiveFeed";
import WaitingRoom from "@/components/console/WaitingRoom";
import QrModal from "@/components/console/QrModal";
import StudentInspector from "@/components/console/StudentInspector";
import ProjectorMode from "@/components/console/ProjectorMode";
import AugmentPanel from "@/components/console/AugmentPanel";
import Ticker from "@/components/ui/Ticker";
import { AGENTS } from "@/lib/data/taxonomy";

/** tone presets for the floating HUD telemetry chips over the stage */
const CHIP_TONE = {
  dim: "text-dim",
  cyan: "text-cyan-300",
  lime: "text-lime-300",
  amber: "text-amber-300",
  rose: "text-rose-300",
} as const;

/** one floating glass chip — informational only (the rail is pointer-transparent) */
function HudChip({
  tone = "dim",
  children,
}: {
  tone?: keyof typeof CHIP_TONE;
  children: ReactNode;
}) {
  return (
    <span
      className={`glass rounded-full inline-flex items-center gap-2 px-3 py-1.5 mono text-[10px] font-medium uppercase tracking-[0.16em] ${CHIP_TONE[tone]}`}
    >
      {children}
    </span>
  );
}

/**
 * Drawer — slides up over the stage's bottom edge on open and rides back
 * down on close (transform/opacity only). Children are snapshotted while
 * open so the exit transition still paints after the parent state clears.
 */
function Drawer({ open, children }: { open: boolean; children: ReactNode }) {
  const [mounted, setMounted] = useState(open);
  const [entered, setEntered] = useState(false);
  const lastChildren = useRef<ReactNode>(children);
  if (open) lastChildren.current = children;

  useEffect(() => {
    if (open) {
      setMounted(true);
      // double rAF: commit the closed pose first, then transition it in
      const r2 = requestAnimationFrame(() =>
        requestAnimationFrame(() => setEntered(true))
      );
      return () => cancelAnimationFrame(r2);
    }
    setEntered(false);
    if (!mounted) return;
    const t = setTimeout(() => setMounted(false), 340);
    return () => clearTimeout(t);
  }, [open, mounted]);

  if (!mounted) return null;
  return (
    <div
      className={`pointer-events-auto motion-safe:transition-[transform,opacity] motion-safe:duration-300 motion-safe:ease-reveal will-change-transform ${
        entered ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"
      }`}
    >
      {open ? children : lastChildren.current}
    </div>
  );
}

export default function Console() {
  const [code, setCode] = useState<string | null>(null);
  const [snap, setSnap] = useState<Snap | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [selectedStorm, setSelectedStorm] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [projector, setProjector] = useState(false);
  const [augmentOpen, setAugmentOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [healed, setHealed] = useState(false);
  const [booting, setBooting] = useState(true);
  const [feedFilter, setFeedFilter] = useState<string | null>(null);
  const [hoveredStorm, setHoveredStorm] = useState<string | null>(null);
  const seenSeq = useRef(0);
  const waveRef = useRef(1);
  const esRef = useRef<EventSource | null>(null);
  const [sseUp, setSseUp] = useState(false);

  // resolve the room code once
  useEffect(() => {
    const c = window.location.pathname.split("/").pop() ?? "";
    setCode(decodeURIComponent(c));
  }, []);

  // pre-warm the 3D chunk while the boot sequence plays
  useEffect(() => {
    const t = setTimeout(() => {
      void import("@/components/dashboard/Map3D");
    }, 1200);
    return () => clearTimeout(t);
  }, []);

  // ---- SSE live connection ------------------------------------------------
  useEffect(() => {
    if (!code) return;
    const es = new EventSource(`/api/scan/${code}/stream`);
    esRef.current = es;
    es.onopen = () => setSseUp(true);
    es.onerror = () => setSseUp(false);
    es.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      setSseUp(true);
      if (msg.type === "snapshot") {
        const s = msg.payload as Snap;
        if (s.code === "DEN-4721" && !s.isDemo) return; // stale demo shape guard
        setSnap(s);
        for (const e of s.events) seenSeq.current = Math.max(seenSeq.current, e.seq);
      } else if (msg.type === "event") {
        const e = msg.payload as SnapEvent;
        if (e.seq <= seenSeq.current) return;
        seenSeq.current = e.seq;
        setSnap((prev) =>
          prev
            ? {
                ...prev,
                events: [...prev.events.slice(-200), e],
              }
            : prev
        );
      }
    };
    return () => {
      es.close();
      esRef.current = null;
    };
  }, [code]);

  // snapshot fallback poll while the stream is down (stale-tab safe)
  useEffect(() => {
    if (!code) return;
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      if (esRef.current?.readyState === 1) return;
      // serverless isolates shard requests — a room created a moment ago
      // may not be visible on the isolate this read lands on. Retry a few
      // times before declaring the room gone, then keep polling as before.
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const r = await fetch(`/api/scan/${code}`, { cache: "no-store" });
          if (r.ok) {
            setSnap(await r.json());
            return;
          }
          if (r.status === 404 && attempt < 2) {
            await new Promise((res) => setTimeout(res, 350 * (attempt + 1)));
            continue;
          }
          if (r.status === 404) setNotFound(true);
          return;
        } catch {
          return; // network — the interval will try again
        }
      }
    };
    // immediate first poll: a dropped stream shouldn't mean a 20s blind boot
    void poll();
    const t = setInterval(poll, 20000);
    return () => clearInterval(t);
  }, [code]);

  const action = useCallback(
    async (path: string, body?: unknown) => {
      if (!code) return;
      setBusy(path);
      try {
        await fetch(`/api/scan/${code}/${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body ?? {}),
        });
      } finally {
        setBusy(null);
      }
    },
    [code]
  );

  // the healing wave — a green sweep when the re-measure lands
  useEffect(() => {
    if (!snap) return;
    if (snap.wave === 2 && waveRef.current === 1) {
      waveRef.current = 2;
      setHealed(true);
      const t = setTimeout(() => setHealed(false), 1700);
      return () => clearTimeout(t);
    }
    if (snap.wave === 1) waveRef.current = 1;
  }, [snap?.wave]);

  // ⌘K palette / Esc handling
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
      if (e.key === "Escape") {
        setQrOpen(false);
        setPaletteOpen(false);
        setDismissed(true);
        setSelectedStudent(null);
        setProjector(false);
      }
      if (e.key.toLowerCase() === "p" && snap && !projector && document.activeElement === document.body) {
        e.preventDefault();
        setProjector(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [snap, projector]);

  const selected = dismissed
    ? null
    : snap?.storms.find((s) => s.id === selectedStorm) ?? snap?.storms[0] ?? null;
  const selectedPlan = snap?.plans.find((p) => p.stormId === selected?.id) ?? null;
  const student = useMemo(
    () => snap?.students.find((s) => s.id === selectedStudent) ?? null,
    [snap?.students, selectedStudent]
  );
  const inspectByName = useCallback(
    (name: string) => {
      const st = snap?.students.find((s) => s.name === name);
      if (st) setSelectedStudent(st.id);
    },
    [snap?.students]
  );
  // storm hover on a card → highlight that storm's students on the map
  const highlightIds = useMemo(() => {
    if (!hoveredStorm) return undefined;
    const storm = snap?.storms.find((s) => s.id === hoveredStorm);
    if (!storm) return undefined;
    return storm.students.map((m) => m.studentId);
  }, [hoveredStorm, snap?.storms]);
  const isEmptyLiveRoom = !!snap && !snap.isDemo && snap.students.length === 0;

  function openStorm(id: string) {
    setSelectedStorm(id);
    setDismissed(false);
    setSelectedStudent(null);
  }

  function openStudent(id: string | null) {
    setSelectedStudent(id);
  }

  // teacher closes the room — back to mission control
  async function closeThisRoom() {
    if (!code) return;
    setBusy("close");
    try {
      await fetch(`/api/scan/${code}/close`, { method: "POST" });
      window.location.href = "/app";
    } finally {
      setBusy(null);
    }
  }

  // the full analysis, typeset for the binder — the deterministic report lands
  // instantly; a saved augment key adds the executive read + cached storm reads
  async function downloadPdf() {
    if (!snap || pdfBusy) return;
    setPdfBusy(true);
    try {
      const [{ downloadAnalysisPdf }, augment, { getAugmentConfig }] = await Promise.all([
        import("@/lib/report/analysisPdf"),
        import("@/lib/augment/reads"),
        import("@/lib/augment/keys"),
      ]);
      let extras: Parameters<typeof downloadAnalysisPdf>[1] = undefined;
      const cachedReads = () => {
        const stormReads = augment.allStormReads();
        return Object.keys(stormReads).length > 0 ? stormReads : undefined;
      };
      if (getAugmentConfig()) {
        try {
          const aiSummary = await augment.augmentClassSummary(snap);
          extras = { aiSummary, stormReads: cachedReads() };
        } catch {
          // the report never depends on the augment layer — fall back to deterministic
          extras = { stormReads: cachedReads() };
        }
      } else {
        extras = { stormReads: cachedReads() };
      }
      await downloadAnalysisPdf(snap, extras);
    } finally {
      setPdfBusy(false);
    }
  }

  // ── not found ────────────────────────────────────────────────────────────
  if (notFound) {
    return (
      <main className="min-h-screen bg-void text-ink flex flex-col items-center justify-center px-6">
        <div className="max-w-md w-full text-center">
          <p className="hud-label mb-3">scan not found</p>
          <h1 className="font-display font-semibold text-4xl leading-[1.05] tracking-[-0.02em]">
            That room isn&apos;t open<span className="serif-accent text-signal">.</span>
          </h1>
          <p className="text-dim mt-4 leading-relaxed text-[15px]">
            {code ? (
              <>
                No scan answers to <span className="mono text-signal">{code}</span>. Rooms live
                in the browser session that opened them — create a fresh one from mission control.
              </>
            ) : (
              "The room code is missing. Head back to mission control and open a scan."
            )}
          </p>
          <Link href="/app" className="btn-primary mt-6">
            ← mission control
          </Link>
        </div>
      </main>
    );
  }

  // the waiting-room briefing cards — teacher guidance while the room fills
  const howItWorks = (
    <div className="grid sm:grid-cols-3 gap-3">
      {[
        {
          n: "01",
          t: "Put the code on the board",
          d: "DEN-… joins straight from any phone browser — no accounts, no app store, no IT ticket.",
        },
        {
          n: "02",
          t: "Students write their reasoning",
          d: "8 fraction items, ~3 minutes. The Scribe parses answers to exact rationals as they type.",
        },
        {
          n: "03",
          t: "The map builds itself",
          d: "Every submission is diagnosed against 9 documented misconceptions — watch storms light up the second two students share one.",
        },
      ].map((s) => (
        <div key={s.n} className="glass rounded-lg p-3.5 border-dashed hud-corners">
          <p className="section-index">{s.n}</p>
          <p className="font-medium text-[14px] mt-1.5 leading-snug">{s.t}</p>
          <p className="text-[12px] text-dim mt-1.5 leading-relaxed">{s.d}</p>
        </div>
      ))}
    </div>
  );

  return (
    <main className="relative min-h-screen lg:h-[100dvh] lg:overflow-hidden bg-void text-ink flex flex-col">
      {/* deck backdrop — indigo well + fine grid under the whole console */}
      <div className="fixed inset-0 -z-10 pointer-events-none" aria-hidden="true">
        <div className="absolute inset-0 grid-bg opacity-60" />
        <div className="absolute -top-48 left-1/2 -translate-x-1/2 w-[130vw] h-[62vh] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(99,102,241,0.13),transparent_65%)]" />
      </div>

      <h1 className="sr-only">
        Mission Console — live scan {snap?.code ?? code}
      </h1>

      {booting && snap && (
        <BootSequence
          code={snap.code}
          onDone={() => setBooting(false)}
          agentCount={AGENTS.length}
        />
      )}

      <RoomHeader
        snap={snap}
        sseUp={sseUp}
        busy={busy}
        healed={healed}
        pdfBusy={pdfBusy}
        onAblate={() => action("ablate", { enabled: !!snap?.ablated })}
        onRemeasure={() => action("remeasure")}
        onReplay={() => action("reset")}
        onQr={() => setQrOpen(true)}
        onPdf={downloadPdf}
        onAugment={() => setAugmentOpen(true)}
        onPalette={() => setPaletteOpen(true)}
        onProjector={() => setProjector(true)}
        onClose={closeThisRoom}
      />

      {/* replay progress */}
      {snap?.replaying && snap.totalExpected && (
        <div className="h-[3px] bg-inset/80 overflow-hidden" role="progressbar">
          <div
            className="h-full w-full origin-left bg-gradient-to-r from-signal/60 via-signal to-lime-300 shadow-[0_0_12px_rgba(163,230,53,0.5)] transition-transform duration-300 ease-out"
            style={{
              transform: `scaleX(${Math.min(100, (snap.metrics.students / snap.totalExpected) * 100) / 100})`,
            }}
          />
        </div>
      )}

      {/* ── the ops deck: crew rail · map stage · signal rail ─────────────── */}
      <div className="relative z-[1] flex-1 min-h-0 w-full max-w-[1680px] mx-auto grid grid-cols-1 gap-3 p-3 sm:p-4 lg:grid-cols-[248px_minmax(0,1fr)_336px] xl:grid-cols-[262px_minmax(0,1fr)_356px]">
        {/* ------- left rail · crew + vitals ------- */}
        <aside
          className="order-2 lg:order-none space-y-3 lg:min-h-0 lg:overflow-y-auto lg:pr-1"
          aria-label="Agents and metrics"
        >
          <AgentRoster snap={snap} onFilterAgent={(a) => setFeedFilter(a)} feedFilter={feedFilter} />
          <MetricsPanel snap={snap} />
        </aside>

        {/* ------- center · the stage ------- */}
        <section
          className="order-1 lg:order-none min-w-0 min-h-0 flex flex-col gap-3"
          aria-label="Knowledge map"
        >
          <div className="relative h-[440px] sm:h-[500px] lg:h-auto lg:flex-1 lg:min-h-0 glass rounded-xl hud-corners overflow-hidden">
            {snap ? (
              <>
                <Map3D
                  students={snap.students}
                  storms={snap.storms}
                  wave={snap.wave}
                  skills={snap.kit.skills}
                  scanning={snap.replaying}
                  onSelectStorm={openStorm}
                  onSelectStudent={openStudent}
                  selectedStormId={selected?.id ?? null}
                  selectedStudentId={selectedStudent}
                  highlightStudentIds={highlightIds}
                />
                {healed && <div className="heal-sweep" aria-hidden="true" />}

                {/* floating HUD telemetry — pointer-transparent over the map,
                    tucked below the map's own drag/zoom hint (top-left) */}
                <div className="absolute left-3 top-[60px] z-[11] flex flex-wrap gap-2 pointer-events-none">
                  <HudChip tone={sseUp ? "lime" : "amber"}>
                    <span
                      className={`status-dot ${sseUp ? "" : "animate-tick"}`}
                      style={{ color: sseUp ? "#A3E635" : "#F59E0B" }}
                      aria-hidden="true"
                    />
                    {sseUp ? "live" : "reconnecting"}
                  </HudChip>
                  {snap.wave === 2 && <HudChip tone="cyan">wave 2 · re-measured</HudChip>}
                  {snap.ablated && (
                    <HudChip tone="amber">
                      <span
                        className="status-dot animate-tick"
                        style={{ color: "#F59E0B" }}
                        aria-hidden="true"
                      />
                      core-only mode
                    </HudChip>
                  )}
                </div>
                <div className="absolute right-3 top-3 z-[11] flex flex-wrap gap-2 justify-end pointer-events-none">
                  <HudChip>
                    <span className="text-faint normal-case tracking-[0.1em]">scanned</span>
                    <Ticker
                      value={snap.metrics.students}
                      className="text-cyan-300 font-semibold tabular"
                    />
                    {snap.totalExpected != null && (
                      <span className="text-faint">/ {snap.totalExpected}</span>
                    )}
                  </HudChip>
                  {snap.liveCount > 0 && (
                    <HudChip tone="lime">
                      <span className="status-dot" style={{ color: "#A3E635" }} aria-hidden="true" />
                      {snap.liveCount} live
                    </HudChip>
                  )}
                  {snap.storms.length > 0 && (
                    <HudChip tone="rose">storms {snap.metrics.storms}</HudChip>
                  )}
                </div>

                {isEmptyLiveRoom && (
                  <div className="absolute inset-0 z-10">
                    <WaitingRoom
                      code={snap.code}
                      className={snap.className}
                      seats={snap.seats}
                      kitName={snap.kit.name}
                      itemCount={snap.kit.itemCount}
                      minutes={snap.kit.minutes}
                      joined={snap.students.length}
                      onQr={() => setQrOpen(true)}
                    />
                  </div>
                )}

                {/* bottom drawers — dossier + inspector slide up over the stage */}
                <div className="absolute inset-x-0 bottom-0 z-20 max-h-full p-3 flex flex-col gap-3 overflow-y-auto overscroll-contain pointer-events-none">
                  <Drawer open={!!student}>
                    {student && (
                      <div className="max-h-[38vh] overflow-y-auto overscroll-contain rounded-xl">
                        <StudentInspector
                          student={student}
                          storms={snap.storms.filter((s) =>
                            s.students.some((m) => m.studentId === student.id)
                          )}
                          onClose={() => setSelectedStudent(null)}
                        />
                      </div>
                    )}
                  </Drawer>
                  <Drawer open={!!selected}>
                    {selected && (
                      <div className="max-h-[50vh] overflow-y-auto overscroll-contain rounded-xl">
                        <Dossier
                          storm={selected}
                          plan={selectedPlan}
                          snap={snap}
                          onClose={() => setDismissed(true)}
                          onInspectStudent={inspectByName}
                        />
                      </div>
                    )}
                  </Drawer>
                </div>
              </>
            ) : (
              <>
                <MapLoader />
                <p className="absolute inset-x-0 bottom-4 text-center mono text-[11px] text-faint">
                  establishing stream <span className="text-dim">{code}</span>
                  <span className="boot-cursor ml-1" aria-hidden="true" />
                </p>
              </>
            )}
          </div>

          {isEmptyLiveRoom && <div className="shrink-0">{howItWorks}</div>}
        </section>

        {/* ------- right rail · storms + signal ------- */}
        <aside
          className="order-3 lg:order-none space-y-3 lg:min-h-0 lg:overflow-y-auto lg:pr-1"
          aria-label="Storms and agent activity feed"
        >
          {/* the storm grid is rail-width: neutralize its multi-column breakpoints */}
          {snap && !isEmptyLiveRoom && (
            <div className="lg:[&>div]:!grid-cols-none">
              <StormCards
                storms={snap.storms}
                skills={snap.kit.skills}
                selectedId={selected?.id ?? null}
                onSelect={openStorm}
                onHoverStudent={(id) => openStudent(id)}
                onHoverStorm={setHoveredStorm}
              />
            </div>
          )}
          <LiveFeed
            snap={snap}
            filter={feedFilter}
            onClearFilter={() => setFeedFilter(null)}
            onInspectStudent={inspectByName}
          />
        </aside>
      </div>

      <QrModal open={qrOpen} code={snap?.code ?? code ?? ""} className={snap?.className} onClose={() => setQrOpen(false)} />

      <AugmentPanel open={augmentOpen} onClose={() => setAugmentOpen(false)} />

      {projector && snap && (
        <ProjectorMode snap={snap} onClose={() => setProjector(false)} />
      )}

      <CommandPalette
        open={paletteOpen}
        snap={snap}
        onClose={() => setPaletteOpen(false)}
        onAction={action}
        onOpenQr={() => setQrOpen(true)}
      />
    </main>
  );
}
