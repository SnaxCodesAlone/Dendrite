/**
 * StatsBand — the hard-numbers band. Five auditable counters (A2 Ticker,
 * tabular-nums) on a raised strip: agents, taxonomy, scan-to-plan time,
 * suite, determinism. Honest numbers only — every figure is countable in
 * the repo.
 */
import Reveal from "../ui/Reveal";
import Ticker from "../ui/Ticker";

type Stat = {
  value: number;
  prefix?: string;
  unit?: string;
  label: string;
  /** signal-lime highlight — reserved for the determinism figure */
  signal?: boolean;
  /** count-up duration override, ms */
  duration?: number;
};

const STATS: Stat[] = [
  { value: 8, label: "coordinated diagnostic agents" },
  { value: 9, label: "documented misconceptions in the taxonomy" },
  {
    value: 10,
    prefix: "<",
    unit: "min",
    label: "whole-class scan → reteach plan",
    duration: 900,
  },
  { value: 74, label: "tests green across the suite" },
  {
    value: 100,
    unit: "%",
    label: "deterministic engine — same input, same output",
    signal: true,
  },
];

function StatCell({ stat }: { stat: Stat }) {
  return (
    <div className="border-l border-subline pl-5 sm:pl-6">
      <div
        className={`font-display font-semibold tabular text-[40px] sm:text-[54px] leading-none ${
          stat.signal ? "text-signal" : "text-ink"
        }`}
      >
        {stat.prefix && (
          <span className="text-[0.5em] font-medium text-dim">{stat.prefix}</span>
        )}
        <Ticker value={stat.value} duration={stat.duration ?? 1400} />
        {stat.unit && (
          <span className="ml-1 text-[0.4em] font-medium text-dim">{stat.unit}</span>
        )}
      </div>
      <div className="hud-label mt-3">{stat.label}</div>
    </div>
  );
}

export default function StatsBand() {
  return (
    <section className="relative overflow-hidden border-y border-subline bg-raised">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 60% 80% at 50% 0%, rgba(110,123,242,0.06), transparent 70%)",
        }}
      />
      <div className="max-w-[1200px] mx-auto px-6 sm:px-8 py-16 sm:py-24">
        <Reveal>
          <p className="section-index mb-4">[01] · THE HARD NUMBERS</p>
          <h2 className="font-display font-semibold text-[32px] sm:text-[48px] leading-[1.1] tracking-[-0.02em] max-w-[28ch]">
            An engine you can <span className="grad-text">audit line by line.</span>
          </h2>
        </Reveal>
        <div className="mt-12 sm:mt-16 grid grid-cols-2 gap-x-6 gap-y-12 lg:grid-cols-5">
          {STATS.map((s, i) => (
            <Reveal
              key={s.label}
              delay={i * 90}
              className={i === STATS.length - 1 ? "col-span-2 lg:col-span-1" : ""}
            >
              <StatCell stat={s} />
            </Reveal>
          ))}
        </div>
        <Reveal delay={200}>
          <p className="mt-10 text-sm text-dim max-w-[72ch] leading-relaxed">
            Every figure above is countable in the repo — clone it and check.{" "}
            <a
              href="#receipts"
              className="mono text-[12px] text-accent underline decoration-subline underline-offset-4 transition-colors duration-200 hover:text-cyan-200 hover:decoration-strongline"
            >
              open the receipts ↓
            </a>
          </p>
        </Reveal>
      </div>
    </section>
  );
}
