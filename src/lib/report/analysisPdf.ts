/**
 * analysisPdf — the teacher's printable mission report.
 *
 * everything happens client-side: buildReportData marshals a Snap into a
 * pure, serializable ReportData model (the whole pdf, pre-cooked), then
 * buildAnalysisPdf paints that model onto us-letter pages with jsPDF's
 * built-in helvetica only. no fonts to fetch, no network — the download
 * works offline in a classroom. light theme on purpose: teachers print it.
 */
import { jsPDF } from "jspdf";
import type { Snap } from "@/lib/types/console";

// ---------------------------------------------------------------------------
// public api types
// ---------------------------------------------------------------------------

/** an ai-generated read that a teacher reviews before it ships anywhere */
export interface AugmentRead {
  provider: string;
  model: string;
  text: string;
}

/** optional ai marshalling — everything here is teacher-review tooling */
export interface ReportExtras {
  aiSummary?: AugmentRead | null;
  stormReads?: Record<string, AugmentRead>;
}

export interface ReportChip {
  label: string;
  value: string;
  bar?: number; // 0-100, drawn as a small meter inside the chip
  barColor?: string;
}

export interface ReportSkillRow {
  id: string;
  name: string;
  avgPct: number | null; // null = not enough data
  observed: number;
  total: number;
}

export interface ReportStudentRow {
  id: string;
  name: string;
  items: number;
  correct: number;
  avgMasteryPct: number | null;
  weakestSkill: string | null;
  weakestPct: number | null;
  flagged: string[]; // "Mediant addition ×3" — resolved from storms/plans
  undetected: number;
}

export interface ReportStormBlock {
  id: string;
  index: number;
  caseNo: string; // ST-01, matching the console dossier
  misconceptionName: string;
  misconceptionId: string;
  skillName: string;
  size: number;
  severity: number;
  severityPct: number; // clamped 0-100 for the meter
  confidencePct: number;
  evidenceQuote: string;
  students: { name: string; quote: string }[];
  read: AugmentRead | null;
}

export interface ReportStation {
  station: string;
  title: string;
  minutes: number;
  grouping: string;
  steps: string[];
}

export interface ReportPlanBlock {
  index: number;
  headline: string;
  skillName: string;
  strategy: string;
  citation: string | null;
  stations: ReportStation[];
  students: string[];
}

export interface ReportReviewRow {
  studentName: string;
  skillName: string;
  dueInDays: number;
  stability: number;
  difficulty: number;
}

/** the pure intermediate model — everything the pdf needs, pre-marshalled */
export interface ReportData {
  code: string;
  className: string;
  topic: string;
  ablated: boolean;
  generatedLabel: string; // en-us date
  metaChips: ReportChip[];
  glanceChips: ReportChip[];
  aiSummary: AugmentRead | null;
  skillRows: ReportSkillRow[];
  storms: ReportStormBlock[];
  stormEmpty: string;
  plans: ReportPlanBlock[];
  planEmpty: string;
  students: ReportStudentRow[];
  rosterEmpty: string;
  showUndetected: boolean;
  reviews: ReportReviewRow[];
}

// ---------------------------------------------------------------------------
// winansi sanitization — the standard 14 fonts cannot render most of unicode
// ---------------------------------------------------------------------------

/** cp1252 glyphs above latin-1: quotes, dashes, bullet, ellipsis, tm… */
const WIN_ANSI_EXTRA = new Set([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030,
  0x0160, 0x2039, 0x0152, 0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022,
  0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178,
]);

/** every string that reaches jsPDF goes through here first */
export function sanitize(input: string): string {
  const pre = input
    .replace(/\u2192/g, "->") // →
    .replace(/\u2248/g, "~") // ≈
    .replace(/\u2265/g, ">=") // ≥
    .replace(/\u2264/g, "<=") // ≤
    .replace(/\u2726/g, "") // ✦ decorative spark
    .replace(/\u2713/g, "*") // ✓
    .replace(/\u2605/g, "*"); // ★
  let out = "";
  for (const ch of pre) {
    const cp = ch.codePointAt(0) as number;
    if (cp === 10) {
      out += ch; // paragraph breaks survive (splitTextToSize honors them)
      continue;
    }
    if (cp < 32 || cp > 0xffff) continue; // controls + emoji/astral: gone
    if (cp <= 0xff || WIN_ANSI_EXTRA.has(cp)) {
      out += ch; // latin-1 + the cp1252 extras are safe in helvetica
      continue;
    }
    out += "-"; // anything else the standard fonts can't draw
  }
  return out;
}

// ---------------------------------------------------------------------------
// small pure helpers
// ---------------------------------------------------------------------------

const clampPct = (v: number): number => Math.max(0, Math.min(100, Math.round(v)));
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const pctLabel = (v: number | null): string => (isNum(v) ? `${clampPct(v)}%` : "—");

/** "DEN-4721" / "den 4721" / "a/b:c" → a filename-safe [A-Z0-9-] code */
function cleanCode(code: string): string {
  return code
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function reportFileName(snap: Snap): string {
  return `dendrite-${cleanCode(snap.code) || "ROOM"}-analysis.pdf`;
}

// ---------------------------------------------------------------------------
// buildReportData — snap + extras → the full pre-marshalled report model
// ---------------------------------------------------------------------------

export function buildReportData(snap: Snap, extras: ReportExtras = {}): ReportData {
  const { kit, metrics, students, storms, plans, reviews } = snap;

  const generatedLabel = new Date(snap.createdAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  // misconception ids → names, derived from what the snapshot itself carries
  // (storms carry names; unresolvable ids render as-is — honest, not guessed)
  const mcNames = new Map<string, string>();
  for (const s of storms) {
    if (!mcNames.has(s.misconceptionId)) mcNames.set(s.misconceptionId, s.misconceptionName);
  }

  const metaChips: ReportChip[] = [
    { label: "generated", value: generatedLabel },
    { label: "kit", value: `${kit.name} · ${kit.itemCount} items · ${kit.minutes} min` },
    { label: "seats", value: String(snap.seats) },
    { label: "scan wave", value: String(snap.wave) },
    { label: "status", value: snap.status === "complete" ? "complete" : "live" },
    { label: "mode", value: snap.ablated ? "core-only" : "full pipeline" },
    { label: "pipeline", value: `${Math.max(0, Math.round(metrics.avgPipelineMs))} ms avg` },
  ];

  const glanceChips: ReportChip[] = [
    { label: "students", value: String(metrics.students) },
    { label: "items scored", value: String(metrics.itemsScored) },
    { label: "accuracy", value: pctLabel(metrics.accuracy * 100) },
    { label: "diagnosed misconceptions", value: String(metrics.diagnosedMisconceptions) },
    { label: "uninterpretable", value: String(metrics.uninterpretable) },
    { label: "storms", value: String(metrics.storms) },
    { label: "reteach plans", value: String(metrics.plans) },
    { label: "reviews scheduled", value: String(metrics.reviewsScheduled) },
  ];

  // per-skill class average + how many students actually produced data
  const skillRows: ReportSkillRow[] = kit.skills.map((sk) => {
    const avg = metrics.skillMastery[sk.id];
    const observed = students.filter((st) => isNum(st.mastery[sk.id])).length;
    return {
      id: sk.id,
      name: sk.name,
      avgPct: isNum(avg) ? clampPct(avg * 100) : null,
      observed,
      total: students.length,
    };
  });

  const studentRows: ReportStudentRow[] = students.map((st) => {
    const entries = Object.entries(st.mastery).filter(([, v]) => isNum(v));
    const avg =
      entries.length === 0
        ? null
        : clampPct((entries.reduce((a, [, v]) => a + v, 0) / entries.length) * 100);
    // weakest = lowest mastery; kit order breaks ties so it stays deterministic
    let weakestSkill: string | null = null;
    let weakestPct: number | null = null;
    for (const sk of kit.skills) {
      const v = st.mastery[sk.id];
      if (!isNum(v)) continue;
      if (weakestPct === null || v * 100 < weakestPct) {
        weakestPct = v * 100;
        weakestSkill = sk.name;
      }
    }
    const flagged = Object.entries(st.misconceptions)
      .filter(([, c]) => isNum(c) && c > 0)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([id, c]) => `${mcNames.get(id) ?? id} ×${c}`);
    return {
      id: st.id,
      name: st.name,
      items: st.items,
      correct: st.correct,
      avgMasteryPct: avg,
      weakestSkill,
      weakestPct,
      flagged,
      undetected: st.undetected,
    };
  });

  const stormBlocks: ReportStormBlock[] = storms.map((s, i) => ({
    id: s.id,
    index: i + 1,
    caseNo: `ST-${String(i + 1).padStart(2, "0")}`,
    misconceptionName: s.misconceptionName,
    misconceptionId: s.misconceptionId,
    skillName: kit.skills.find((sk) => sk.id === s.skill)?.name ?? s.skill,
    size: s.size,
    severity: isNum(s.severity) ? Math.max(0, Math.min(1, s.severity)) : 0,
    severityPct: clampPct(s.severity * 100),
    confidencePct: clampPct(s.confidence * 100),
    evidenceQuote: s.evidenceQuote,
    students: s.students.map((x) => ({ name: x.name, quote: x.quote })),
    read: extras.stormReads?.[s.id] ?? null,
  }));

  const planBlocks: ReportPlanBlock[] = plans.map((p, i) => ({
    index: i + 1,
    headline: p.headline,
    skillName: kit.skills.find((sk) => sk.id === p.skill)?.name ?? p.skill,
    strategy: p.strategy,
    citation: p.citation ?? null,
    stations: p.stations.map((st) => ({
      station: st.station,
      title: st.title,
      minutes: st.minutes,
      grouping: st.grouping,
      steps: st.steps,
    })),
    students: p.students,
  }));

  const reviewRows: ReportReviewRow[] = reviews.map((r) => ({
    studentName: r.studentName,
    skillName: kit.skills.find((sk) => sk.id === r.skill)?.name ?? r.skill,
    dueInDays: r.dueInDays,
    stability: r.stability,
    difficulty: r.difficulty,
  }));

  const ai = extras.aiSummary;
  return {
    code: snap.code,
    className: snap.className,
    topic: snap.topic,
    ablated: snap.ablated,
    generatedLabel,
    metaChips,
    glanceChips,
    aiSummary: ai && ai.text.trim() ? { provider: ai.provider, model: ai.model, text: ai.text } : null,
    skillRows,
    storms: stormBlocks,
    stormEmpty: "No storms formed — no two students shared the same misconception signature.",
    plans: planBlocks,
    planEmpty: "No reteach plans yet — the Architect drafts plans once storms finalize.",
    students: studentRows,
    rosterEmpty: "No students scanned yet — the roster fills as answers stream in.",
    showUndetected: students.some((st) => st.undetected > 0),
    reviews: reviewRows,
  };
}

// ---------------------------------------------------------------------------
// the painter — a tiny layout engine on top of jsPDF
// ---------------------------------------------------------------------------

// palette (light theme — near-black ink, deep cyan section labels,
// deep rose severity accents, lime for solid mastery)
const INK = "#0B0D14";
const CYAN = "#0E7490";
const ROSE = "#BE123C";
const LIME = "#3F6212";
const GRAY = "#4B5563";
const RULE = "#E2E8F0";
const TINT = "#F6F8FB"; // alternating table rows / chip fill
const SOFT = "#F0F9FF"; // ai-read boxes

const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN = 46;
const CW = PAGE_W - MARGIN * 2; // 520pt of content
const TOP = MARGIN;
const BOTTOM = PAGE_H - 52; // content stops above the footer rule

const FONT = "helvetica"; // built-in family only — no font files, ever
type FStyle = "normal" | "bold" | "italic";

function paintReport(d: ReportData): jsPDF {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter" });
  doc.setProperties({
    title: `DENDRITE mission analysis — ${sanitize(d.code)}`,
    subject: sanitize(`${d.className} · ${d.topic}`),
    author: "DENDRITE",
    creator: "DENDRITE — generated locally in the browser",
  });

  let y = TOP;

  // -- primitive helpers ---------------------------------------------------

  function font(style: FStyle, size: number, color = INK): void {
    doc.setFont(FONT, style);
    doc.setFontSize(size);
    doc.setTextColor(color);
  }

  /** measured width of a sanitized string in the given face */
  function tw(text: string, style: FStyle, size: number): number {
    font(style, size);
    return doc.getTextWidth(sanitize(text));
  }

  /** wrap in the given face — splitTextToSize honors \n */
  function wrap(text: string, width: number, style: FStyle = "normal", size = 10): string[] {
    font(style, size);
    const t = sanitize(text);
    if (!t) return [""];
    return doc.splitTextToSize(t, width) as string[];
  }

  /** page-break guard: push the cursor to a fresh page when out of room */
  function ensure(h: number): void {
    if (y + h > BOTTOM) {
      doc.addPage();
      y = TOP;
    }
  }

  function hairline(x1: number, x2: number, at: number, w = 0.5, color = RULE): void {
    doc.setDrawColor(color);
    doc.setLineWidth(w);
    doc.line(x1, at, x2, at);
  }

  function drawBar(pct: number, x: number, at: number, w: number, color: string): void {
    const p = Math.max(0, Math.min(1, pct / 100));
    doc.setFillColor(RULE);
    doc.roundedRect(x, at, w, 4, 2, 2, "F");
    if (p >= 0.02) {
      doc.setFillColor(color);
      doc.roundedRect(x, at, Math.max(4, w * p), 4, 2, 2, "F");
    }
  }

  const masteryColor = (pct: number): string => (pct >= 70 ? LIME : CYAN);

  // -- structural helpers --------------------------------------------------

  function heading(label: string, spaceBefore = 16): void {
    y += spaceBefore;
    // heading + rule + its sub-line + one content line — headers never
    // strand alone at a page bottom
    ensure(68);
    font("bold", 13, CYAN);
    doc.text(sanitize(label).toUpperCase(), MARGIN, y, { charSpace: 1.1 });
    y += 8;
    hairline(MARGIN, MARGIN + CW, y, 0.8);
    y += 16;
  }

  function sub(label: string, x = MARGIN): void {
    y += 4;
    ensure(20);
    font("bold", 8, GRAY);
    doc.text(sanitize(label).toUpperCase(), x, y, { charSpace: 0.6 });
    y += 11;
  }

  function para(
    text: string,
    size = 10,
    opts: { style?: FStyle; color?: string; x?: number; width?: number } = {}
  ): void {
    const x = opts.x ?? MARGIN;
    const width = opts.width ?? CW;
    const leading = size * 1.45;
    const lines = wrap(text, width, opts.style ?? "normal", size);
    font(opts.style ?? "normal", size, opts.color ?? INK);
    for (const ln of lines) {
      ensure(leading);
      doc.text(ln, x, y);
      y += leading;
    }
  }

  /**
   * chips — small filled rounded rects, label + value (and an optional meter).
   * stacked = the big stat chips (label above value); inline = compact meta.
   */
  function chipRow(
    items: ReportChip[],
    opts: { x?: number; width?: number; stacked?: boolean } = {}
  ): void {
    const x0 = opts.x ?? MARGIN;
    const width = opts.width ?? CW;
    const stacked = opts.stacked ?? false;
    const h = stacked ? 31 : 20;
    const gap = 6;
    const padX = stacked ? 9 : 8;
    const measured = items.map((it) => {
      const label = sanitize(it.label).toUpperCase();
      const labelW = tw(label, "normal", 6.5) + label.length * 0.5; // charSpace 0.5
      const valueW = tw(it.value, "bold", stacked ? 10.5 : 8.5);
      const barW = typeof it.bar === "number" ? 52 : 0;
      const w =
        (stacked ? Math.max(labelW, valueW) : labelW + (valueW ? 4 + valueW : 0)) +
        barW +
        padX * 2;
      return { it, label, labelW, valueW, w };
    });
    // pack into rows that fit the given width
    const rows: typeof measured[] = [];
    let row: typeof measured = [];
    let used = 0;
    for (const m of measured) {
      if (row.length && used + gap + m.w > width) {
        rows.push(row);
        row = [];
        used = 0;
      }
      row.push(m);
      used += (row.length > 1 ? gap : 0) + m.w;
    }
    if (row.length) rows.push(row);
    for (const r of rows) {
      ensure(h);
      let x = x0;
      for (const m of r) {
        doc.setFillColor(TINT);
        doc.setDrawColor(RULE);
        doc.setLineWidth(0.6);
        doc.roundedRect(x, y, m.w, h, 3, 3, "FD");
        if (stacked) {
          font("normal", 6.5, GRAY);
          doc.text(m.label, x + padX, y + 11, { charSpace: 0.5 });
          font("bold", 10.5, INK);
          doc.text(sanitize(m.it.value), x + padX, y + 24);
        } else {
          font("normal", 6.5, GRAY);
          doc.text(m.label, x + padX, y + 13, { charSpace: 0.5 });
          font("bold", 8.5, INK);
          doc.text(sanitize(m.it.value), x + padX + m.labelW + 4, y + 13);
          if (typeof m.it.bar === "number") {
            drawBar(m.it.bar, x + padX + m.labelW + 8 + m.valueW, y + 8, 44, m.it.barColor ?? ROSE);
          }
        }
        x += m.w + gap;
      }
      y += h + gap;
    }
    y -= 2; // tighten the last gap into whatever spacing follows
  }

  // -- the ruled table ------------------------------------------------------

  interface TCell {
    text: string;
    align?: "left" | "right";
    gray?: boolean;
    bold?: boolean;
    size?: number;
    bar?: number; // 0-100 meter drawn under the text
    barColor?: string;
  }

  function rowHeights(rows: TCell[][], widths: number[]): number[] {
    return rows.map((cells) => {
      let h = 0;
      let bar = 0;
      cells.forEach((c, i) => {
        const size = c.size ?? 8.5;
        const n = wrap(c.text, widths[i] - 10, c.bold ? "bold" : "normal", size).length;
        h = Math.max(h, n * size * 1.3);
        if (typeof c.bar === "number") bar = 8;
      });
      return h + 10 + bar;
    });
  }

  /** header + rows + trailing gap — for block pre-measurement */
  function tableHeight(rows: TCell[][], widths: number[]): number {
    return 13 + rowHeights(rows, widths).reduce((a, b) => a + b, 0) + 3;
  }

  function drawTable(headers: string[], rows: TCell[][], widths: number[], x0 = MARGIN): void {
    const tableW = widths.reduce((a, b) => a + b, 0);
    const drawHead = (): void => {
      let x = x0;
      headers.forEach((hd, i) => {
        const label = sanitize(hd).toUpperCase();
        // headers must fit their column: shrink the face before ever overflowing
        let size = 8;
        while (size > 6 && tw(label, "bold", size) + label.length * 0.4 > widths[i] - 7) {
          size -= 0.25;
        }
        font("bold", size, GRAY);
        doc.text(label, x + 4, y + 6, { charSpace: 0.4 });
        x += widths[i];
      });
      y += 9;
      hairline(x0, x0 + tableW, y, 0.9);
      y += 5;
    };
    ensure(34);
    drawHead();
    const heights = rowHeights(rows, widths);
    rows.forEach((cells, ri) => {
      const rh = heights[ri];
      if (y + rh > BOTTOM) {
        // a row is never split across pages; the header re-inks above it
        doc.addPage();
        y = TOP;
        drawHead();
      }
      if (ri % 2 === 1) {
        doc.setFillColor(TINT);
        doc.rect(x0, y, tableW, rh, "F");
      }
      let cx = x0;
      cells.forEach((c, ci) => {
        const cw = widths[ci];
        const size = c.size ?? 8.5;
        const style: FStyle = c.bold ? "bold" : "normal";
        const lines = wrap(c.text, cw - 10, style, size);
        font(style, size, c.gray ? GRAY : INK);
        let ty = y + 4 + size * 0.78;
        for (const ln of lines) {
          const tx = c.align === "right" ? cx + cw - 5 - doc.getTextWidth(ln) : cx + 5;
          doc.text(ln, tx, ty);
          ty += size * 1.3;
        }
        if (typeof c.bar === "number") {
          drawBar(c.bar, cx + 5, y + 4 + lines.length * size * 1.3 + 1, cw - 10, c.barColor ?? CYAN);
        }
        cx += cw;
      });
      hairline(x0, x0 + tableW, y + rh, 0.5);
      y += rh;
    });
    y += 3;
  }

  // -- ai-read boxes (tinted, cyan left edge, clearly teacher-review tooling)

  function aiBoxMetrics(body: string, bodySize: number, note: boolean, width = CW) {
    const lines = wrap(body, width - 24, "normal", bodySize);
    return { lines, h: 21 + lines.length * bodySize * 1.4 + (note ? 11 : 0) + 9 };
  }

  function aiBox(
    title: string,
    body: string,
    note: string | null,
    bodySize: number,
    x0 = MARGIN,
    width = CW
  ): void {
    const m = aiBoxMetrics(body, bodySize, !!note, width);
    ensure(m.h + 8);
    const top = y;
    doc.setFillColor(SOFT);
    doc.rect(x0, top, width, m.h, "F");
    doc.setFillColor(CYAN);
    doc.rect(x0, top, 3, m.h, "F");
    const tx = x0 + 15;
    font("bold", 8, CYAN);
    doc.text(sanitize(title).toUpperCase(), tx, top + 15, { charSpace: 0.5 });
    font("normal", bodySize, INK);
    let ty = top + 21 + bodySize * 0.95;
    for (const ln of m.lines) {
      doc.text(ln, tx, ty);
      ty += bodySize * 1.4;
    }
    if (note) {
      font("italic", 7, GRAY);
      doc.text(sanitize(note), tx, ty + 2);
    }
    y = top + m.h + 8;
  }

  // -- storm block (bordered, rose edge — the alert cards of the report) ----

  function stormBlock(s: ReportStormBlock): void {
    const pad = 12;
    const x0 = MARGIN + pad;
    const innerW = CW - pad * 2;
    const caughtWidths = [128, innerW - 128];
    const studentRows: TCell[][] = s.students.map((st) => [
      { text: st.name, bold: true },
      { text: st.quote || "—", gray: true },
    ]);
    const read = s.read && s.read.text.trim() ? s.read : null;
    const readM = read ? aiBoxMetrics(read.text, 9.5, true, innerW) : null;
    const quoteText = s.evidenceQuote.trim() ? `“${s.evidenceQuote.trim()}”` : "";
    const quoteLines = quoteText ? wrap(quoteText, innerW, "italic", 9.5) : [];

    // pre-measure the whole block so the border never splits across pages
    const h =
      21 + // case tag + name baseline
      13 + // skill line
      19 + // gap → chips
      24 + // one chip row (values are short — single row by construction)
      4 +
      (quoteText ? 15 + quoteLines.length * 11.5 + 6 : 0) +
      15 + // "caught in the storm" label
      tableHeight(studentRows, caughtWidths) +
      (readM ? readM.h + 8 : 0) +
      pad;

    const boxed = h <= BOTTOM - TOP;
    if (boxed) ensure(h + 10);
    const top = y;
    if (boxed) {
      doc.setDrawColor(RULE);
      doc.setLineWidth(0.8);
      doc.rect(MARGIN, top, CW, h, "S");
      doc.setFillColor(ROSE);
      doc.rect(MARGIN, top, 3, h, "F");
    }
    y = top + 21;
    font("bold", 8, ROSE);
    doc.text(s.caseNo, x0, y, { charSpace: 0.8 });
    font("bold", 12.5, INK);
    doc.text(sanitize(s.misconceptionName), x0 + 36, y);
    y += 13;
    font("normal", 8.5, GRAY);
    doc.text(sanitize(`${s.skillName} · signature ${s.misconceptionId}`), x0, y);
    y += 19;
    chipRow(
      [
        { label: "students caught", value: String(s.size) },
        { label: "severity", value: s.severity.toFixed(2), bar: s.severityPct, barColor: ROSE },
        { label: "confidence", value: `${s.confidencePct}%` },
      ],
      { x: x0, width: innerW }
    );
    y += 4;
    if (quoteText) {
      sub("evidence", x0);
      font("italic", 9.5, INK);
      for (const ln of quoteLines) {
        doc.text(ln, x0, y);
        y += 11.5;
      }
      y += 6;
    }
    sub("caught in the storm", x0);
    drawTable(["student", "in their own words"], studentRows, caughtWidths, x0);
    y += 4;
    if (read) {
      aiBox(
        `augment read — ${read.provider} · ${read.model}`,
        read.text,
        "ai-assisted reading · teacher-review tooling",
        9.5,
        x0,
        innerW
      );
    }
    y = boxed ? top + h + 10 : y + 10;
  }

  // -- reteach plan block ---------------------------------------------------

  function planBlock(p: ReportPlanBlock): void {
    const widths = [56, 150, 30, 68, 216]; // station, title, min, grouping, steps
    const stationRows: TCell[][] = p.stations.map((st) => [
      { text: st.station, gray: true },
      { text: st.title, bold: true },
      { text: String(st.minutes), align: "right" },
      { text: st.grouping, gray: true },
      { text: st.steps.map((x, i) => `${i + 1}. ${x}`).join("\n") },
    ]);
    const headlineLines = wrap(p.headline, CW, "bold", 12);
    const strategyLines = wrap(p.strategy, CW, "normal", 10);
    const citationText = p.citation ? `evidence base — ${p.citation}` : "";
    const citationLines = citationText ? wrap(citationText, CW, "italic", 8) : [];
    const studentLines = wrap(`students — ${p.students.join(", ")}`, CW, "normal", 8.5);

    const h =
      11 + // plan tag line
      6 +
      headlineLines.length * 14.5 +
      4 +
      strategyLines.length * 14.5 +
      4 +
      citationLines.length * 10.5 +
      4 +
      tableHeight(stationRows, widths) +
      4 +
      studentLines.length * 11 +
      2;

    // keep a whole plan on one page when possible (teachers tear these out)
    const tight = h <= BOTTOM - TOP;
    if (tight) ensure(h + 10);
    const top = y;

    font("bold", 8, GRAY);
    doc.text(
      sanitize(`plan ${String(p.index).padStart(2, "0")} · ${p.skillName}`).toUpperCase(),
      MARGIN,
      y,
      { charSpace: 0.6 }
    );
    y += 6 + 11;
    font("bold", 12, INK);
    for (const ln of headlineLines) {
      doc.text(ln, MARGIN, y);
      y += 14.5;
    }
    y += 4;
    font("normal", 10, INK);
    for (const ln of strategyLines) {
      doc.text(ln, MARGIN, y);
      y += 14.5;
    }
    y += 4;
    if (citationLines.length) {
      font("italic", 8, GRAY);
      for (const ln of citationLines) {
        doc.text(ln, MARGIN, y);
        y += 10.5;
      }
      y += 4;
    }
    drawTable(["station", "title", "min", "grouping", "steps"], stationRows, widths);
    y += 4;
    font("normal", 8.5, GRAY);
    for (const ln of studentLines) {
      doc.text(ln, MARGIN, y);
      y += 11;
    }
    y = tight ? top + h + 12 : y + 10;
  }

  // -- page 1 header band ---------------------------------------------------

  function headerBand(): void {
    doc.setFillColor(CYAN);
    doc.rect(MARGIN, 38, CW, 3, "F"); // top accent
    y = 54;
    font("bold", 8, GRAY);
    doc.text("DENDRITE — MISSION ANALYSIS", MARGIN, y, { charSpace: 1.8 });
    y = 88;
    font("bold", 30, INK);
    doc.text(sanitize(d.code), MARGIN, y);
    y = 106;
    font("normal", 10.5, GRAY);
    doc.text(sanitize(`${d.className} · ${d.topic}`), MARGIN, y);
    y = 120;
    hairline(MARGIN, MARGIN + CW, y, 0.8);
    y = 134;
    if (d.ablated) {
      doc.setFillColor(TINT);
      doc.rect(MARGIN, y - 9, CW, 20, "F");
      doc.setFillColor(ROSE);
      doc.rect(MARGIN, y - 9, 3, 20, "F");
      font("bold", 8.5, ROSE);
      doc.text(
        sanitize("core-only mode — storms and reteach plans were suppressed for this scan"),
        MARGIN + 12,
        y + 5
      );
      y += 30;
    }
  }

  // -- footer pass (every page) ----------------------------------------------

  function footers(): void {
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      hairline(MARGIN, PAGE_W - MARGIN, 752, 0.5);
      font("normal", 7, GRAY);
      const left = `DENDRITE · mission analysis — ${sanitize(d.code)}`;
      doc.text(left, MARGIN, 763);
      const right = "generated locally in the browser · dendrite-forgehacks-tcc8.zai-ai.site";
      const rightW = doc.getTextWidth(right);
      doc.text(right, PAGE_W - MARGIN - rightW, 763);
      // "page x of y" sits in the center-right gap between the two
      const label = `page ${i} of ${n}`;
      const labelW = doc.getTextWidth(label);
      const gapStart = MARGIN + doc.getTextWidth(left) + 16;
      const gapEnd = PAGE_W - MARGIN - rightW - 16;
      const cx = Math.max(
        gapStart,
        Math.min(gapEnd - labelW, gapStart + (gapEnd - gapStart - labelW) / 2)
      );
      doc.text(label, cx, 763);
    }
  }

  // -- assemble ---------------------------------------------------------------

  headerBand();
  chipRow(d.metaChips); // inline meta chips

  heading("at a glance");
  chipRow(d.glanceChips, { stacked: true });
  y += 4;

  if (d.aiSummary) {
    aiBox(
      `executive read — generated with ${d.aiSummary.provider} · ${d.aiSummary.model}`,
      d.aiSummary.text,
      "ai-assisted draft · teacher-reviewed tooling",
      10.5
    );
  }

  heading("skill mastery");
  drawTable(
    ["skill", "class average", "students observed"],
    d.skillRows.map<TCell[]>((r) => [
      { text: r.name, bold: true },
      r.avgPct == null
        ? { text: "no data yet", gray: true }
        : { text: `${r.avgPct}%`, bar: r.avgPct, barColor: masteryColor(r.avgPct) },
      { text: `${r.observed} of ${r.total}`, gray: true },
    ]),
    [272, 146, 102]
  );

  heading("misconception storms");
  if (!d.storms.length) {
    para(d.stormEmpty, 10, { color: GRAY, style: "italic" });
  } else {
    sub(`${d.storms.length} signature clusters · sorted by size`);
    for (const s of d.storms) stormBlock(s);
  }

  heading("reteach plans");
  if (!d.plans.length) {
    para(d.planEmpty, 10, { color: GRAY, style: "italic" });
  } else {
    sub("architect — 3-station interventions, teacher-editable");
    for (const p of d.plans) planBlock(p);
  }

  heading("roster");
  if (!d.students.length) {
    para(d.rosterEmpty, 10, { color: GRAY, style: "italic" });
  } else {
    sub(`${d.students.length} students scanned`);
    const hasU = d.showUndetected;
    const headers = [
      "student",
      "items",
      "correct",
      "avg mastery",
      "weakest skill",
      "flagged misconceptions",
      ...(hasU ? ["undet."] : []),
    ];
    const widths = hasU ? [82, 36, 48, 92, 100, 106, 56] : [90, 38, 50, 104, 116, 122];
    drawTable(
      headers,
      d.students.map<TCell[]>((r) => [
        { text: r.name, bold: true },
        { text: String(r.items), align: "right", gray: true },
        { text: String(r.correct), align: "right" },
        r.avgMasteryPct == null
          ? { text: "—", gray: true }
          : {
              text: `${r.avgMasteryPct}%`,
              bar: r.avgMasteryPct,
              barColor: masteryColor(r.avgMasteryPct),
            },
        { text: r.weakestSkill ?? "—", gray: true },
        { text: r.flagged.join(", ") || "—", gray: true },
        ...(hasU ? [{ text: String(r.undetected), align: "right" as const, gray: true }] : []),
      ]),
      widths
    );
  }

  if (d.reviews.length) {
    heading("spaced review queue");
    sub("gardener — fsrs retrieval checks");
    drawTable(
      ["student", "skill", "due in", "stability", "difficulty"],
      d.reviews.map<TCell[]>((r) => [
        { text: r.studentName, bold: true },
        { text: r.skillName },
        { text: `${r.dueInDays}d`, align: "right", gray: true },
        { text: r.stability.toFixed(1), align: "right", gray: true },
        { text: r.difficulty.toFixed(1), align: "right", gray: true },
      ]),
      [140, 210, 50, 60, 60]
    );
  }

  footers();
  return doc;
}

// ---------------------------------------------------------------------------
// public api — doc factory, bytes, download
// ---------------------------------------------------------------------------

export function buildAnalysisPdf(snap: Snap, extras?: ReportExtras): jsPDF {
  return paintReport(buildReportData(snap, extras));
}

export async function renderAnalysisPdfBytes(snap: Snap, extras?: ReportExtras): Promise<Uint8Array> {
  return new Uint8Array(buildAnalysisPdf(snap, extras).output("arraybuffer"));
}

export async function downloadAnalysisPdf(snap: Snap, extras?: ReportExtras): Promise<void> {
  if (typeof document !== "undefined") {
    // browser: jsPDF triggers the save dialog itself
    buildAnalysisPdf(snap, extras).save(reportFileName(snap));
    return;
  }
  // bun/node (sample render / server): write the sample to the working dir
  const bytes = await renderAnalysisPdfBytes(snap, extras);
  const g = globalThis as unknown as {
    Bun?: { write(dest: string, data: Uint8Array): Promise<number | Uint8Array> };
  };
  if (typeof g.Bun?.write === "function") {
    await g.Bun.write("dendrite-report-sample.pdf", bytes);
    return;
  }
  // node fallback — kept out of the client bundle; never runs in a browser
  const fs = await import(/* webpackIgnore: true */ "node:fs");
  await fs.promises.writeFile("dendrite-report-sample.pdf", bytes);
}
