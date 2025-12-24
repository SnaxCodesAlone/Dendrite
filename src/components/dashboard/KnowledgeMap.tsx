"use client";

/**
 * The Knowledge Map — the instant, zero-dependency fallback.
 *
 * A pure canvas-2D projection of the same mission the WebGL map flies: a
 * ring of skill nodes anchors the class; every student is a glowing dot
 * pulled toward what they DON'T know (force ∝ 1 − mastery) — the cloud
 * itself is the diagnosis. Storms hang a red-orange puff halo on the skill
 * they poison, live students carry a signal ring, and a radar sweep plays
 * across the floor while a scan streams in. Wave 2 flips the pull toward
 * what each student has MASTERED — the healing migration — flashing the
 * cores signal-lime once it lands. No three, no WebGL: plain-number
 * springs, a yaw/tilt/perspective camera the teacher can drag and zoom,
 * and a full first frame in well under 50ms — same ops palette and node
 * semantics as the WebGL map. Used whenever WebGL is unavailable or
 * motion is reduced. Interaction contract matches Map3D: click a student
 * selects the student, click a skill selects its worst storm, empty space
 * clears the selection, hover shows a tooltip.
 */
import { useEffect, useRef, useState } from "react";

export interface MapStudent {
  id: string;
  name: string;
  live: boolean;
  mastery: Record<string, number>;
  misconceptions: Record<string, number>;
}

export interface MapStorm {
  id: string;
  skill: string;
  misconceptionId: string;
  misconceptionName: string;
  size: number;
  severity: number;
  confidence: number;
  /** Members caught in this storm — snapshot storms carry it. */
  students?: { studentId: string }[];
}

const DEFAULT_SKILLS = [
  { id: "s1-simplify", label: "SIMPLIFY" },
  { id: "s2-add-unlike", label: "ADD UNLIKE" },
  { id: "s3-multiply", label: "MULTIPLY" },
  { id: "s4-divide", label: "DIVIDE" },
  { id: "s5-compare", label: "COMPARE" },
];

// ---- plain-value scene constants ----
const STAR_COUNT = 220; // static backdrop — pre-rendered once, then blitted
const PULSE_MAX = 12; // recycled link-pulse dots — hard 2D perf ceiling
const MAX_STUDENTS = 120;
const RING_R = 9; // the skill ring radius
const FLOOR_Y = -6;
const MIGRATE_FRAMES = 70; // wave-2 healing surge, in frames

// ---- ops palette — the overhaul brief's deep-space tokens, shared with Map3D ----
// base #05070F · electric cyan #22D3EE · violet #8B5CF6 · signal-lime #A3E635 · amber #F59E0B · rose #F43F5E
const OK_RGB = "163,230,53"; // signal-lime — mastery ≥ 0.7, landed healing, live signal
const WARN_RGB = "245,158,11"; // amber — 0.4 ≤ mastery < 0.7
const BAD_RGB = "244,63,94"; // rose — mastery < 0.4 (danger)
const SIGNAL_RGB = "163,230,53"; // signal-lime — live students + focused traffic
const ACCENT_RGB = "34,211,238"; // electric cyan — primary HUD accent
const STORM_RGB = "244,63,94"; // rose — a poison cloud
const VIOLET_RGB = "139,92,246"; // the far nebula
const NO_DATA_RGB = "133,135,142";
const OK_CH: readonly number[] = [163, 230, 53];
const WARN_CH: readonly number[] = [245, 158, 11];
const BAD_CH: readonly number[] = [244, 63, 94];
const NO_DATA_CH: readonly number[] = [133, 135, 142];

// pre-baked style strings — the frame path never assembles a color
const GRID_STROKE = "rgba(58,62,74,0.5)";
const LINK_STROKE = `rgba(${ACCENT_RGB},0.1)`;
const LINK_FOCUS_STROKE = `rgba(${SIGNAL_RGB},0.35)`;
const NODE_RING_STROKE = `rgba(${ACCENT_RGB},0.5)`;
const HOVER_RING_STROKE = `rgba(${ACCENT_RGB},0.9)`;
const SEL_RING_STROKE = `rgba(${ACCENT_RGB},0.95)`;
const LIVE_RING_STROKE = `rgba(${SIGNAL_RGB},0.85)`;
const CORE_OK = `rgba(${OK_RGB},0.95)`;
const CORE_WARN = `rgba(${WARN_RGB},0.95)`;
const CORE_BAD = `rgba(${BAD_RGB},0.95)`;
const CORE_NO_DATA = `rgba(${NO_DATA_RGB},0.95)`;
const PCT_OK = `rgba(${OK_RGB},0.92)`;
const PCT_WARN = `rgba(${WARN_RGB},0.92)`;
const PCT_BAD = `rgba(${BAD_RGB},0.92)`;
const PCT_NO_DATA = `rgba(${NO_DATA_RGB},0.85)`;

function masteryCh(m: number) {
  return m >= 0.7 ? OK_CH : m >= 0.4 ? WARN_CH : BAD_CH;
}
function masteryCore(m: number) {
  return m >= 0.7 ? CORE_OK : m >= 0.4 ? CORE_WARN : CORE_BAD;
}
function masteryPct(m: number) {
  return m >= 0.7 ? PCT_OK : m >= 0.4 ? PCT_WARN : PCT_BAD;
}
function masteryCss(m: number) {
  return m >= 0.7 ? "#A3E635" : m >= 0.4 ? "#F59E0B" : "#F43F5E";
}
/** channel-blend a mastery triple toward signal-lime by t — the wave-2 landing flash */
function blendToward(from: readonly number[], to: readonly number[], t: number) {
  return `rgba(${Math.round(from[0] + (to[0] - from[0]) * t)},${Math.round(from[1] + (to[1] - from[1]) * t)},${Math.round(
    from[2] + (to[2] - from[2]) * t
  )},0.95)`;
}

/** deterministic 0..1 from a string — per-student cloud offsets without state */
function hash01(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return ((h >>> 0) % 1000) / 1000;
}

type HoverState =
  | { kind: "student"; id: string; x: number; y: number }
  | { kind: "skill"; index: number; x: number; y: number }
  | null;

export default function KnowledgeMap({
  students,
  storms,
  wave,
  skills,
  scanning = false,
  onSelectStorm,
  onSelectStudent,
  selectedStormId,
  selectedStudentId,
  highlightStudentIds,
}: {
  students: MapStudent[];
  storms: MapStorm[];
  wave: number;
  /** the kit's skills — the map renders whatever the room runs on */
  skills?: { id: string; short: string }[];
  /** true while a scan wave is streaming in — sweeps the floor radar */
  scanning?: boolean;
  onSelectStorm: (stormId: string) => void;
  onSelectStudent?: (studentId: string | null) => void;
  selectedStormId?: string | null;
  selectedStudentId?: string | null;
  highlightStudentIds?: string[];
}) {
  const skillList =
    skills && skills.length
      ? skills.map((s) => ({ id: s.id, label: s.short.toUpperCase().slice(0, 14) }))
      : DEFAULT_SKILLS;

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hovered, setHovered] = useState<HoverState>(null);

  // latest-prop refs — the RAF loop reads these; the effect never re-runs
  const dataRef = useRef({ students, storms, wave, scanning });
  const skillsRef = useRef(skillList);
  const skillsKeyRef = useRef("");
  const selectedStormRef = useRef<string | null>(selectedStormId ?? null);
  const selectedStudentRef = useRef<string | null>(selectedStudentId ?? null);
  const highlightRef = useRef<string[] | undefined>(highlightStudentIds);
  const stormClickRef = useRef(onSelectStorm);
  const studentClickRef = useRef<((id: string | null) => void) | undefined>(onSelectStudent);

  dataRef.current = { students, storms, wave, scanning };
  skillsRef.current = skillList;
  skillsKeyRef.current = skillList.map((s) => s.id).join("|");
  selectedStormRef.current = selectedStormId ?? null;
  selectedStudentRef.current = selectedStudentId ?? null;
  highlightRef.current = highlightStudentIds;
  stormClickRef.current = onSelectStorm;
  studentClickRef.current = onSelectStudent;

  useEffect(() => {
    const canvasEl = canvasRef.current;
    const containerEl = containerRef.current;
    if (!canvasEl || !containerEl) return;
    const canvas: HTMLCanvasElement = canvasEl;
    const container: HTMLDivElement = containerEl;
    const ctx0 = canvas.getContext("2d");
    if (!ctx0) return; // no 2D context — the console keeps working
    const ctx = ctx0; // non-null alias so the guard's narrowing reaches every closure below
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // canvas ctx.font can't resolve CSS custom properties — probe the mono stack
    const probe = document.createElement("div");
    probe.className = "mono";
    probe.style.display = "none";
    document.body.appendChild(probe);
    const monoStack = getComputedStyle(probe).fontFamily || "ui-monospace, monospace";
    probe.remove();

    // label fonts cached by pixel size — canvas font strings are built once
    const fontCache = new Map<number, string>();
    function monoFont(px: number) {
      let f = fontCache.get(px);
      if (!f) {
        f = `600 ${px}px ${monoStack}`;
        fontCache.set(px, f);
      }
      return f;
    }
    // the selected-skill pulse ring, quantized to 24 steps so no string is built per frame
    const pulseStrokes: string[] = [];
    function selPulseStroke(step: number) {
      let s = pulseStrokes[step];
      if (!s) {
        s = `rgba(${ACCENT_RGB},${(step / 24).toFixed(3)})`;
        pulseStrokes[step] = s;
      }
      return s;
    }

    // ---- pre-rendered sprites (tiny offscreen canvases; nothing external) ----
    function makeGlowSprite(rgb: string, size = 32): HTMLCanvasElement {
      const cnv = document.createElement("canvas");
      cnv.width = cnv.height = size;
      const g = cnv.getContext("2d")!;
      const c = size / 2;
      const grad = g.createRadialGradient(c, c, 0, c, c, c);
      grad.addColorStop(0, `rgba(${rgb},1)`);
      grad.addColorStop(0.25, `rgba(${rgb},0.55)`);
      grad.addColorStop(0.6, `rgba(${rgb},0.14)`);
      grad.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      return cnv;
    }
    const sprite = {
      accent: makeGlowSprite(ACCENT_RGB),
      signal: makeGlowSprite(SIGNAL_RGB),
      storm: makeGlowSprite(STORM_RGB),
      ok: makeGlowSprite(OK_RGB),
      warn: makeGlowSprite(WARN_RGB),
      bad: makeGlowSprite(BAD_RGB),
      star: makeGlowSprite("235,240,255", 16),
    };
    function masterySprite(m: number) {
      return m >= 0.7 ? sprite.ok : m >= 0.4 ? sprite.warn : sprite.bad;
    }
    // the radar afterglow — a wedge of fading radii, drawn once
    const sweepTex = (() => {
      const size = 256;
      const cnv = document.createElement("canvas");
      cnv.width = cnv.height = size;
      const g = cnv.getContext("2d")!;
      const c = size / 2;
      const steps = 140;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 0.55;
        g.strokeStyle = `rgba(255,255,255,${(Math.pow(1 - i / steps, 2) * 0.85).toFixed(3)})`;
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(c, c);
        g.lineTo(c + Math.cos(a) * size, c + Math.sin(a) * size);
        g.stroke();
      }
      return cnv;
    })();
    // the static deep-space backdrop — stars + nebulae, blitted per frame
    let skyCanvas = document.createElement("canvas");
    function buildSky(w: number, h: number) {
      skyCanvas.width = w;
      skyCanvas.height = h;
      const g = skyCanvas.getContext("2d")!;
      g.clearRect(0, 0, w, h);
      for (const n of [
        { x: 0.24 * w, y: 0.1 * h, r: 0.42 * Math.min(w, h), c: ACCENT_RGB, a: 0.07 },
        { x: 0.82 * w, y: 0.82 * h, r: 0.48 * Math.min(w, h), c: VIOLET_RGB, a: 0.09 },
      ]) {
        const grad = g.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
        grad.addColorStop(0, `rgba(${n.c},${n.a})`);
        grad.addColorStop(1, `rgba(${n.c},0)`);
        g.fillStyle = grad;
        g.fillRect(0, 0, w, h);
      }
      for (let i = 0; i < STAR_COUNT; i++) {
        const x = hash01(`star${i}x`) * w;
        const y = hash01(`star${i}y`) * h;
        const s = 0.5 + hash01(`star${i}s`) * 1.6;
        g.globalAlpha = 0.25 + hash01(`star${i}a`) * 0.6;
        g.drawImage(sprite.star, x - s * 4, y - s * 4, s * 8, s * 8);
      }
      g.globalAlpha = 1;
    }

    // ---- camera: yaw / tilt / distance — plain numbers, drag + wheel ----
    const cam = {
      yaw: -Math.PI / 2,
      tilt: 0.5, // ≈ the WebGL map's (0,13,24) perch
      dist: 27.5,
      focal: 640, // set on resize: the ring spans ~70% of the short edge
      w: 1,
      h: 1,
      cx: 0,
      cy: 0,
    };
    let lastPX = 0;
    let lastPY = 0;
    let dirty = true; // reduced-motion mode renders only when something moved

    // scratch projection — one out struct, zero allocations per point
    const P = { x: 0, y: 0, d: 0, f: 0 };
    function project(x: number, y: number, z: number) {
      const cy = Math.cos(cam.yaw);
      const sy = Math.sin(cam.yaw);
      const xr = x * cy - z * sy;
      const zr = x * sy + z * cy;
      const ct = Math.cos(cam.tilt);
      const st = Math.sin(cam.tilt);
      const d = Math.max(4, cam.dist - (zr * ct + y * st));
      const f = cam.focal / d;
      P.x = cam.cx + xr * f;
      P.y = cam.cy - (y * ct - zr * st) * f;
      P.d = d;
      P.f = f;
      return P;
    }

    // ---- skill nodes ----
    // the label dial bakes at a fixed 28/24px and blits at pf/15 — the pf the bake is
    // measured at — so text tracks perspective like the old per-frame fillText math
    // (28/15 ≈ pf·1.9, 24/15 = pf·1.6) while bakes happen only when the pct moves
    const LBL_FONT = 28; // label line, bake px
    const LBL_PCT = 24; // pct line, bake px
    const LBL_PF = 15; // the bake's reference perspective factor
    const LBL_H = 96; // bake height — both lines plus the shadow halo fit
    const LBL_PAD = 16; // side pad so the 8px shadow never clips
    const LBL_Y1 = 24; // label-line center from the bake top; pct center sits 1.5·15 below
    type SkillVis = {
      id: string;
      label: string;
      x: number;
      y: number;
      z: number;
      baseY: number;
      avg: number; // class-average mastery, -1 = not observed
      avgPct: number;
      px: number;
      py: number;
      pf: number;
      pd: number;
      labelCv: HTMLCanvasElement; // the baked name+pct dial — blitted per frame, never re-rendered
      labelKey: number; // the avgPct the bake was built for — pct moved → re-bake
    };
    let skillVis: SkillVis[] = [];
    let skillIdxById = new Map<string, number>();

    const stormsBySkill = new Map<number, MapStorm[]>();
    // halo bake geometry: one 320px bake per storm holds the full puff envelope —
    // outermost puff center at 1 radius plus half a 0.55-scaled sprite (2.4×0.55/2) —
    // so the frame blit at 2×HALO_ENV radii reads the exact cloud size the puffs painted
    const HALO_BAKE = 320;
    const HALO_ENV = 1 + (2.4 * 0.55) / 2; // envelope half-width in radii: 1.66
    type Halo = {
      stormId: string;
      skillIdx: number;
      baseOpacity: number;
      rotSpeed: number;
      radius: number;
      count: number;
      phase: number;
      puffA: Float64Array; // per-puff angle offsets — hashed once, never per frame
      puffR: Float64Array; // per-puff radius factors
      puffY: Float64Array; // per-puff height factors
      puffO: Float64Array; // per-puff opacity factors
      bake: HTMLCanvasElement; // the puffs pre-rendered once at sync — one blit per frame
    };
    let halos: Halo[] = [];

    // ---- students: plain-number spring physics, same as the WebGL map ----
    type Pt = {
      id: string;
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      phase: number;
      offT: number;
      offR: number;
      offY: number;
      mastery: number[];
      weakest: number;
      strongest: number;
      weakM: number;
      strongM: number;
      mAvg: number;
      live: boolean;
      px: number;
      py: number;
      pf: number;
      pd: number;
    };
    const pool = new Map<string, Pt>();
    let particles: Pt[] = [];
    let lastStudents: MapStudent[] | null = null;
    let lastStorms: MapStorm[] | null = null;
    let stormsChanged = false;
    let builtSkillsKey = "";

    // scratch measurer for label bakes — fonts resolve once, bakes are sync-path only
    const labelMeasure = document.createElement("canvas").getContext("2d")!;

    // bake the two-line label dial (name + class pct) with the same dark shadow halo
    // the per-frame fillText pair drew — the frame path blits it as a single image
    function bakeSkillLabel(sv: SkillVis) {
      labelMeasure.font = monoFont(LBL_FONT);
      const labelW = labelMeasure.measureText(sv.label).width;
      labelMeasure.font = monoFont(LBL_PCT);
      const pctTxt = sv.avgPct >= 0 ? `${sv.avgPct}%` : "—";
      const pctW = labelMeasure.measureText(pctTxt).width;
      const w = Math.ceil(Math.max(labelW, pctW)) + LBL_PAD * 2;
      const cv = sv.labelCv;
      cv.width = w; // sizing clears the canvas — every bake redraws both lines whole
      cv.height = LBL_H;
      const g = cv.getContext("2d")!;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.shadowColor = "rgba(4,5,7,0.9)";
      g.shadowBlur = 8;
      g.font = monoFont(LBL_FONT);
      g.fillStyle = "rgba(245,246,248,0.92)";
      g.fillText(sv.label, w / 2, LBL_Y1);
      g.font = monoFont(LBL_PCT);
      g.fillStyle = sv.avgPct >= 0 ? masteryPct(sv.avgPct / 100) : PCT_NO_DATA;
      g.fillText(pctTxt, w / 2, LBL_Y1 + 1.5 * LBL_PF);
      sv.labelKey = sv.avgPct;
    }

    function buildSkills() {
      const list = skillsRef.current;
      skillVis = [];
      skillIdxById = new Map(list.map((s, i) => [s.id, i]));
      halos = [];
      stormsBySkill.clear();
      lastStorms = null; // halos must re-map their skill indices
      for (let i = 0; i < list.length; i++) {
        const a = (i / list.length) * Math.PI * 2 - Math.PI / 2;
        const baseY = Math.sin(i * 2.1) * 0.9; // the ring floats, slightly off-plane
        skillVis.push({
          id: list[i].id,
          label: list[i].label,
          x: Math.cos(a) * RING_R,
          y: baseY,
          z: Math.sin(a) * RING_R,
          baseY,
          avg: -1,
          avgPct: -999, // forces a first label bake
          px: 0,
          py: 0,
          pf: 1,
          pd: 0,
          labelCv: document.createElement("canvas"),
          labelKey: -999,
        });
        bakeSkillLabel(skillVis[i]); // the "—/no data" dial — re-baked when pct data lands
      }
      lastStudents = null; // particles must re-map their skill indices
      dirty = true;
    }

    function syncStudents() {
      const list = dataRef.current.students;
      const skillCount = skillVis.length;
      const clamped = list.length > MAX_STUDENTS ? list.slice(0, MAX_STUDENTS) : list;
      const keep = new Set<string>();
      const next: Pt[] = [];
      for (const st of clamped) {
        keep.add(st.id);
        let p = pool.get(st.id);
        if (!p) {
          // spawn near the ring center — new arrivals visibly migrate out
          p = {
            id: st.id,
            x: (Math.random() - 0.5) * 3,
            y: 0.5 + (Math.random() - 0.5) * 1.6,
            z: (Math.random() - 0.5) * 3,
            vx: 0,
            vy: 0,
            vz: 0,
            phase: Math.random() * Math.PI * 2,
            offT: (hash01(st.id) - 0.5) * 6.4,
            offR: (hash01(st.id + "r") - 0.5) * 3.2,
            offY: (hash01(st.id + "y") - 0.5) * 3.6,
            mastery: [],
            weakest: -1,
            strongest: -1,
            weakM: 1,
            strongM: 0,
            mAvg: 0.4,
            live: st.live,
            px: 0,
            py: 0,
            pf: 1,
            pd: 0,
          };
          pool.set(st.id, p);
        }
        const mastery = new Array<number>(skillCount).fill(-1);
        let sum = 0;
        let obs = 0;
        let weak = -1;
        let strong = -1;
        let weakM = Infinity;
        let strongM = -Infinity;
        for (let i = 0; i < skillCount; i++) {
          const m = st.mastery[skillVis[i].id];
          if (typeof m === "number" && isFinite(m)) {
            mastery[i] = m;
            sum += m;
            obs++;
            if (m < weakM) {
              weakM = m;
              weak = i;
            }
            if (m > strongM) {
              strongM = m;
              strong = i;
            }
          }
        }
        p.mastery = mastery;
        p.weakest = weak;
        p.strongest = strong;
        p.weakM = obs > 0 ? weakM : 1;
        p.strongM = obs > 0 ? strongM : 0;
        p.mAvg = obs > 0 ? sum / obs : 0.4;
        p.live = st.live;
        next.push(p);
      }
      for (const id of Array.from(pool.keys())) {
        if (!keep.has(id)) pool.delete(id); // the student left the room
      }
      particles = next;
      lastStudents = list;
      dirty = true;
      if (reducedMotion) settle(220);
    }

    function syncSkillVisuals() {
      const list = dataRef.current.students;
      for (let i = 0; i < skillVis.length; i++) {
        const sv = skillVis[i];
        let sum = 0;
        let cnt = 0;
        for (const st of list) {
          const m = st.mastery[sv.id];
          if (typeof m === "number" && isFinite(m)) {
            sum += m;
            cnt++;
          }
        }
        sv.avg = cnt > 0 ? sum / cnt : -1;
        sv.avgPct = sv.avg < 0 ? -1 : Math.round(sv.avg * 100);
        if (sv.avgPct !== sv.labelKey) bakeSkillLabel(sv); // pct moved — the dial re-bakes
      }
      dirty = true;
    }

    function syncStorms() {
      const list = dataRef.current.storms;
      lastStorms = list;
      stormsChanged = true;
      halos = [];
      stormsBySkill.clear();
      for (const s of list) {
        const idx = skillIdxById.get(s.skill);
        if (idx === undefined || !skillVis[idx]) continue;
        const arr = stormsBySkill.get(idx);
        if (arr) arr.push(s);
        else stormsBySkill.set(idx, [s]);
        const sev = Math.min(1, Math.max(0, isFinite(s.severity) ? s.severity : 0));
        const sizeN = Math.max(0, isFinite(s.size) ? s.size : 0);
        const count = Math.min(40, Math.max(10, Math.round(12 + sizeN * 2.5)));
        const puffA = new Float64Array(count);
        const puffR = new Float64Array(count);
        const puffY = new Float64Array(count);
        const puffO = new Float64Array(count);
        for (let j = 0; j < count; j++) {
          puffA[j] = hash01(s.id + "a" + j) * Math.PI * 2;
          puffR[j] = 0.35 + 0.65 * hash01(s.id + "r" + j);
          puffY[j] = (hash01(s.id + "y" + j) - 0.5) * 0.7;
          puffO[j] = 0.35 + 0.4 * hash01(s.id + "o" + j);
        }
        // the whole puff disc, pre-rendered once — the frame path blits a single image
        // per storm instead of ~40 projected glow sprites per frame
        const bake = document.createElement("canvas");
        bake.width = bake.height = HALO_BAKE;
        const bg = bake.getContext("2d")!;
        const bc = HALO_BAKE / 2;
        const bpx = bc / HALO_ENV; // bake px at puffR = 1 — the envelope fills the canvas
        const psz = 2.4 * 0.55 * bpx; // the per-frame puff sprite size (puffS × 0.55), bake-scaled
        for (let j = 0; j < count; j++) {
          // baked at rot = 0 — the swirl is a cheap ctx.rotate at blit time. the ×0.5
          // vertical squash keeps the foreshortened flattened-cloud look
          const rj = puffR[j] * bpx;
          bg.globalAlpha = puffO[j];
          bg.drawImage(
            sprite.storm,
            bc + Math.cos(puffA[j]) * rj - psz / 2,
            bc + (Math.sin(puffA[j]) * rj + puffY[j] * bpx) * 0.5 - psz / 2,
            psz,
            psz
          );
        }
        halos.push({
          stormId: s.id,
          skillIdx: idx,
          baseOpacity: 0.25 + 0.45 * sev, // opacity ∝ severity, clamped 0.25–0.7
          rotSpeed: 0.0025 + 0.004 * sev,
          radius: Math.min(2.5 + sizeN * 0.55, 8), // halo radius ∝ storm size
          count,
          phase: hash01(s.id + "p") * Math.PI * 2,
          puffA,
          puffR,
          puffY,
          puffO,
          bake,
        });
      }
      dirty = true;
    }

    let simT = 0;
    let boostFrames = 0; // wave-2 healing surge, in frames
    let greenPulse = 0; // 1 → 0 once the migration has landed
    let lastWave = dataRef.current.wave;

    function stepPhysics() {
      const wave2 = dataRef.current.wave >= 2;
      // the healing wave reads as a surge: springs run ~2.3× while boosted
      const k = 0.02 * (1 + 1.3 * (boostFrames / MIGRATE_FRAMES));
      const wob = reducedMotion ? 0 : 0.016; // subtle idle jitter
      const n = particles.length;
      for (let i = 0; i < n; i++) {
        const p = particles[i];
        // wave 1: pulled toward what they don't know. wave 2: the healing pull.
        const dom = wave2 ? p.strongest : p.weakest;
        const m = wave2 ? p.strongM : p.weakM;
        const w = dom >= 0 ? Math.max(0.15, wave2 ? m : 1 - m) : 0.12;
        let tx: number;
        let ty: number;
        let tz: number;
        if (dom >= 0) {
          const sv = skillVis[dom];
          const a = Math.atan2(sv.z, sv.x); // wrap the cloud around its node
          tx = sv.x + -Math.sin(a) * p.offT + Math.cos(a) * p.offR;
          ty = sv.y + p.offY;
          tz = sv.z + Math.cos(a) * p.offT + Math.sin(a) * p.offR;
        } else {
          tx = 0;
          ty = p.offY * 0.4;
          tz = 0;
        }
        p.phase += 0.02;
        const f = k * w;
        p.vx += (tx - p.x) * f + Math.cos(p.phase * 1.9) * wob;
        p.vy += (ty - p.y) * f + Math.sin(p.phase * 1.5) * wob * 0.8;
        p.vz += (tz - p.z) * f + Math.sin(p.phase * 1.2) * wob;
        p.vx *= 0.9;
        p.vy *= 0.9;
        p.vz *= 0.9;
        p.x += p.vx;
        p.y += p.vy;
        p.z += p.vz;
      }
    }

    function settle(iterations: number) {
      for (let i = 0; i < iterations; i++) stepPhysics();
    }

    // ---- selection focus sets — rebuilt on change, never per frame ----
    let memberSet: Set<string> | null = null;
    let highlightSet: Set<string> | null = null;
    let lastSelStormId: string | null | undefined;
    let lastHighlightRef: string[] | undefined;
    let selectedStormSkillIdx = -1;

    function syncMembers() {
      memberSet = null;
      selectedStormSkillIdx = -1;
      const id = selectedStormRef.current;
      if (!id) return;
      const st = dataRef.current.storms.find((s) => s.id === id);
      if (!st) return;
      const idx = skillIdxById.get(st.skill);
      if (idx !== undefined) selectedStormSkillIdx = idx;
      if (st.students && st.students.length > 0) memberSet = new Set(st.students.map((m) => m.studentId));
      dirty = true;
    }

    // ---- pointer: proximity pick + drag-aware clicks ----
    let hoverStudentId: string | null = null;
    let hoverSkillIdx = -1;
    let isDown = false;
    let dragged = false;
    let downX = 0;
    let downY = 0;

    function pick(mx: number, my: number) {
      hoverStudentId = null;
      hoverSkillIdx = -1;
      let bestD = 18 * 18; // students first, closest wins
      for (const p of particles) {
        const dx = p.px - mx;
        const dy = p.py - my;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          hoverStudentId = p.id;
        }
      }
      if (hoverStudentId) return;
      bestD = 22 * 22;
      for (let i = 0; i < skillVis.length; i++) {
        const sv = skillVis[i];
        const dx = sv.px - mx;
        const dy = sv.py - my;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          hoverSkillIdx = i;
        }
      }
    }

    function onPointerMove(e: PointerEvent) {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      if (isDown) {
        const dx = e.clientX - lastPX;
        const dy = e.clientY - lastPY;
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) dragged = true;
        if (dragged) {
          cam.yaw -= dx * 0.006;
          cam.tilt = Math.min(1.35, Math.max(0.12, cam.tilt + dy * 0.004));
          dirty = true;
        }
        lastPX = e.clientX;
        lastPY = e.clientY;
      }
      pick(mx, my);
      dirty = true; // hover rings repaint even with motion reduced
      canvas.style.cursor = hoverStudentId || hoverSkillIdx >= 0 ? "pointer" : "default";
      if (hoverStudentId) {
        const id = hoverStudentId;
        setHovered((prev) =>
          prev && prev.kind === "student" && prev.id === id && Math.abs(prev.x - mx) < 2 && Math.abs(prev.y - my) < 2
            ? prev
            : { kind: "student", id, x: mx, y: my }
        );
      } else if (hoverSkillIdx >= 0) {
        const idx = hoverSkillIdx;
        setHovered((prev) =>
          prev && prev.kind === "skill" && prev.index === idx && Math.abs(prev.x - mx) < 2 && Math.abs(prev.y - my) < 2
            ? prev
            : { kind: "skill", index: idx, x: mx, y: my }
        );
      } else {
        setHovered((prev) => (prev === null ? prev : null));
      }
    }

    function onPointerDown(e: PointerEvent) {
      isDown = true;
      dragged = false;
      downX = e.clientX;
      downY = e.clientY;
      lastPX = e.clientX;
      lastPY = e.clientY;
    }

    function onPointerUp() {
      isDown = false;
    }

    function onWheel(e: WheelEvent) {
      e.preventDefault();
      cam.dist = Math.min(40, Math.max(14, cam.dist + e.deltaY * 0.02));
      dirty = true;
    }

    function onPointerLeave() {
      hoverStudentId = null;
      hoverSkillIdx = -1;
      isDown = false;
      dragged = false;
      setHovered(null);
      canvas.style.cursor = "default";
    }

    function onClick() {
      if (dragged) return; // a rotation drag is not a click
      if (hoverStudentId) {
        studentClickRef.current?.(hoverStudentId);
        return;
      }
      if (hoverSkillIdx >= 0) {
        const sl = stormsBySkill.get(hoverSkillIdx);
        if (sl && sl.length > 0) {
          let top = sl[0];
          for (const s of sl) if (s.severity > top.severity) top = s;
          stormClickRef.current(top.id); // the worst storm at that skill
        }
        return; // no storm at that skill → no-op
      }
      studentClickRef.current?.(null); // empty space clears the inspector
    }

    canvas.addEventListener("pointermove", onPointerMove, { passive: true }); // never preventDefaults
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointerleave", onPointerLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false }); // zoom calls preventDefault
    canvas.addEventListener("click", onClick);

    // ---- link pulses: recycled sparks on the drift lines ----
    const pulses = Array.from({ length: PULSE_MAX }, () => ({ u: 1, idx: 0 }));
    let pulseCursor = 0;
    let spawnAcc = 0;

    // ---- the frame: data diff → physics → one sorted paint pass ----
    // painter's-pass pool — entries are recycled; the steady state allocates nothing
    type DrawItem = { d: number; kind: 0 | 1 | 2; i: number }; // 0 halo, 1 skill, 2 student
    const drawPool: DrawItem[] = [];
    let drawN = 0;
    function dlPush(d: number, kind: 0 | 1 | 2, i: number) {
      let e = drawPool[drawN];
      if (!e) {
        e = { d, kind, i };
        drawPool[drawN] = e;
      } else {
        e.d = d;
        e.kind = kind;
        e.i = i;
      }
      drawN++;
    }
    function byDepth(a: DrawItem, b: DrawItem) {
      return b.d - a.d; // far first — the painter's pass
    }
    let frameDt = 1 / 60; // the pulse animator reads this — no second clock

    function tick(now: number) {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      frameDt = dt;
      if (!reducedMotion) simT += dt;
      const data = dataRef.current;

      // data diffs by identity — content is immutable snapshots
      if (skillsKeyRef.current !== builtSkillsKey) {
        builtSkillsKey = skillsKeyRef.current;
        buildSkills();
        lastStorms = null;
      }
      let studentsChanged = false;
      if (data.students !== lastStudents) {
        syncStudents();
        studentsChanged = true;
      }
      if (data.storms !== lastStorms) syncStorms();
      if (studentsChanged || stormsChanged) syncSkillVisuals();

      // wave 2: the healing migration — spring surge, then a lime landing pulse
      if (data.wave !== lastWave) {
        const entering2 = data.wave >= 2 && lastWave < 2;
        lastWave = data.wave;
        boostFrames = entering2 ? MIGRATE_FRAMES : 0;
        dirty = true;
      }
      if (boostFrames > 0) {
        boostFrames--;
        if (boostFrames === 0) greenPulse = 1; // the wave has landed
        dirty = true;
      }
      if (greenPulse > 0) {
        greenPulse = Math.max(0, greenPulse - dt / 0.9);
        dirty = true;
      }

      // focus sets rebuild only on change
      if (selectedStormRef.current !== lastSelStormId || stormsChanged) {
        lastSelStormId = selectedStormRef.current;
        syncMembers();
      }
      if (highlightRef.current !== lastHighlightRef) {
        lastHighlightRef = highlightRef.current;
        highlightSet = highlightRef.current && highlightRef.current.length > 0 ? new Set(highlightRef.current) : null;
        dirty = true;
      }
      stormsChanged = false;

      const scanning = !!data.scanning;
      if (!reducedMotion) {
        cam.yaw += dt * 0.05; // the slow ops-orbit — yields to the teacher's drag
        stepPhysics();
      }
      // reduced motion: paint only when something actually changed
      if (!reducedMotion || dirty) {
        draw(scanning);
        dirty = false;
      }
    }

    function drawGlow(img: HTMLCanvasElement, x: number, y: number, s: number, alpha: number) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, x - s / 2, y - s / 2, s, s);
    }

    function draw(scanning: boolean) {
      const w = cam.w;
      const h = cam.h;
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#05070F";
      ctx.fillRect(0, 0, w, h);
      // the static sky: nebulae + stars, breathing almost imperceptibly
      ctx.globalAlpha = reducedMotion ? 0.9 : 0.82 + 0.08 * Math.sin(simT * 0.7);
      ctx.drawImage(skyCanvas, 0, 0, w, h);
      ctx.globalAlpha = 1;

      // ---- floor: polar grid, then the radar sweep while a scan streams ----
      ctx.strokeStyle = GRID_STROKE;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const r of [4.5, 9, 13.5, 18]) {
        for (let i = 0; i < 72; i++) {
          const a0 = (i / 72) * Math.PI * 2;
          project(Math.cos(a0) * r, FLOOR_Y, Math.sin(a0) * r);
          if (i === 0) ctx.moveTo(P.x, P.y);
          else ctx.lineTo(P.x, P.y);
        }
        ctx.closePath();
      }
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        project(Math.cos(a) * 2, FLOOR_Y, Math.sin(a) * 2);
        ctx.moveTo(P.x, P.y);
        project(Math.cos(a) * 18, FLOOR_Y, Math.sin(a) * 18);
        ctx.lineTo(P.x, P.y);
      }
      ctx.stroke();
      if (scanning) {
        project(0, FLOOR_Y, 0);
        const fr = P.f * 18.5;
        ctx.save();
        ctx.translate(P.x, P.y);
        ctx.scale(1, Math.max(0.28, Math.cos(cam.tilt))); // foreshortened to the floor
        ctx.rotate(reducedMotion ? 0 : -simT * 1.5);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.45;
        ctx.drawImage(sweepTex, -fr, -fr, fr * 2, fr * 2);
        ctx.restore();
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
      }

      // ---- cache every projection, then sort far → near ----
      const wave2 = dataRef.current.wave >= 2;
      const selId = selectedStudentRef.current;
      const focus = highlightSet ?? memberSet; // explicit highlight overrides storm members
      for (let i = 0; i < skillVis.length; i++) {
        const sv = skillVis[i];
        sv.y = sv.baseY + (reducedMotion ? 0 : Math.sin(simT * 0.6 + i * 1.7) * 0.3);
        project(sv.x, sv.y, sv.z);
        sv.px = P.x;
        sv.py = P.y;
        sv.pf = P.f;
        sv.pd = P.d;
      }
      for (const p of particles) {
        project(p.x, p.y, p.z);
        p.px = P.x;
        p.py = P.y;
        p.pf = P.f;
        p.pd = P.d;
      }
      drawN = 0;
      for (let hi = 0; hi < halos.length; hi++) dlPush(skillVis[halos[hi].skillIdx].pd, 0, hi);
      for (let i = 0; i < skillVis.length; i++) dlPush(skillVis[i].pd, 1, i);
      for (let i = 0; i < particles.length; i++) dlPush(particles[i].pd, 2, i);
      if (drawPool.length > drawN) drawPool.length = drawN; // drop spares once, not per frame
      drawPool.sort(byDepth);

      // drift links first, under everything that moves
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const p of particles) {
        const dom = wave2 ? p.strongest : p.weakest;
        if (dom < 0) continue;
        const sv = skillVis[dom];
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(sv.px, sv.py);
      }
      ctx.strokeStyle = LINK_STROKE;
      ctx.stroke();
      // focused students ride their links in signal lime
      ctx.beginPath();
      for (const p of particles) {
        const lit = (focus !== null && focus.has(p.id)) || selId === p.id || hoverStudentId === p.id;
        if (!lit) continue;
        const dom = wave2 ? p.strongest : p.weakest;
        if (dom < 0) continue;
        const sv = skillVis[dom];
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(sv.px, sv.py);
      }
      ctx.strokeStyle = LINK_FOCUS_STROKE;
      ctx.stroke();

      const land = greenPulse > 0 ? Math.sin(greenPulse * Math.PI) : 0;
      for (let dn = 0; dn < drawN; dn++) {
        const item = drawPool[dn];
        if (item.kind === 0) {
          // storm halo — the baked puff disc, swirled around the poisoned skill on the
          // same timing the per-puff loop used: one projected point, one blit
          const hl = halos[item.i];
          const sv = skillVis[hl.skillIdx];
          const alpha = Math.min(0.8, hl.baseOpacity * (hl.stormId === selectedStormRef.current ? 1.35 : 1));
          const discRot = reducedMotion ? hl.phase : simT * hl.rotSpeed * 12 + hl.phase;
          project(sv.x, sv.y, sv.z);
          // the bake spans the whole puff envelope (HALO_ENV radii per half-canvas), so
          // 2×HALO_ENV radii is the cloud the ~40 puffs used to paint — same overall size
          const s = sv.pf * hl.radius * 2 * HALO_ENV;
          ctx.save();
          ctx.translate(P.x, P.y);
          ctx.rotate(discRot);
          ctx.globalAlpha = alpha;
          ctx.drawImage(hl.bake, -s / 2, -s / 2, s, s);
          ctx.restore();
        } else if (item.kind === 1) {
          // skill node — glow, mastery core, hover ring, label dial
          const sv = skillVis[item.i];
          const coreFill =
            land > 0
              ? blendToward(sv.avg < 0 ? NO_DATA_CH : masteryCh(sv.avg), OK_CH, land)
              : sv.avg < 0
                ? CORE_NO_DATA
                : masteryCore(sv.avg);
          const hoveredThis = hoverSkillIdx === item.i;
          const coreR = sv.pf * (0.5 + (hoveredThis ? 0.16 : 0.04) + 0.4 * land);
          ctx.globalCompositeOperation = "lighter";
          drawGlow(masterySprite(sv.avg < 0 ? 0.5 : sv.avg), sv.px, sv.py, sv.pf * 3.4 * (hoveredThis ? 1.15 : 1), 0.5);
          ctx.globalCompositeOperation = "source-over";
          ctx.globalAlpha = 1;
          ctx.fillStyle = coreFill;
          ctx.beginPath();
          ctx.arc(sv.px, sv.py, coreR, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = NODE_RING_STROKE;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(sv.px, sv.py, sv.pf * 1.15, 0, Math.PI * 2);
          ctx.stroke();
          if (hoveredThis || item.i === selectedStormSkillIdx) {
            ctx.strokeStyle = hoveredThis
              ? HOVER_RING_STROKE
              : selPulseStroke(Math.round((0.5 + 0.25 * Math.sin(simT * 2.2)) * 24));
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(sv.px, sv.py, sv.pf * (2.3 + (hoveredThis ? 0 : Math.sin(simT * 2.2) * 0.2)), 0, Math.PI * 2);
            ctx.stroke();
          }
          // the label dial: name + class mastery, baked whole and blitted once — the
          // line centers land at pf·3.1 / pf·4.6 exactly where the fillText pair sat
          const lk = sv.pf / LBL_PF;
          const lw = sv.labelCv.width * lk;
          ctx.drawImage(sv.labelCv, sv.px - lw / 2, sv.py + sv.pf * 3.1 - LBL_Y1 * lk, lw, LBL_H * lk);
        } else {
          // student dot — glow + core + live ring + selection ring
          const p = particles[item.i];
          let scale = 1;
          let dim = 1;
          if (focus) {
            if (focus.has(p.id)) scale = 1.3;
            else {
              scale = 0.85;
              dim = 0.6; // others dim to 60%
            }
          }
          if (hoverStudentId === p.id) scale = Math.max(scale, 1.25);
          if (selId === p.id) scale = 1.6;
          ctx.globalCompositeOperation = "lighter";
          drawGlow(masterySprite(p.mAvg), p.px, p.py, p.pf * 3 * scale, 0.5 * dim);
          ctx.globalCompositeOperation = "source-over";
          ctx.globalAlpha = dim;
          ctx.fillStyle = masteryCore(p.mAvg);
          ctx.beginPath();
          ctx.arc(p.px, p.py, p.pf * 0.3 * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          if (p.live) {
            ctx.strokeStyle = LIVE_RING_STROKE;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(p.px, p.py, p.pf * (0.9 + (reducedMotion ? 0 : 0.16 * Math.sin(simT * 4.4))), 0, Math.PI * 2);
            ctx.stroke();
          }
          if (selId === p.id) {
            ctx.strokeStyle = SEL_RING_STROKE;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(p.px, p.py, p.pf * (1.45 + Math.sin(simT * 3) * 0.08), 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      // ---- link pulses: bright sparks easing student → skill ----
      if (!reducedMotion && particles.length > 0) {
        ctx.globalCompositeOperation = "lighter";
        const n = particles.length;
        spawnAcc += frameDt;
        while (spawnAcc >= 0.11) {
          spawnAcc -= 0.11;
          let free = -1;
          for (let i = 0; i < PULSE_MAX; i++)
            if (pulses[i].u >= 1) {
              free = i;
              break;
            }
          if (free < 0) break; // pool exhausted — recycle next frame
          pulses[free].u = 0;
          pulses[free].idx = pulseCursor;
          pulseCursor = (pulseCursor + 1) % n;
        }
        for (const pl of pulses) {
          if (pl.u >= 1) continue;
          pl.u += frameDt * 0.8;
          const p = particles[pl.idx];
          const dom = p ? (wave2 ? p.strongest : p.weakest) : -1;
          if (dom < 0 || pl.u >= 1) {
            pl.u = 1;
            continue;
          }
          const e = pl.u * pl.u * (3 - 2 * pl.u); // smoothstep — sparks ease out on arrival
          const sv = skillVis[dom];
          const x = p.px + (sv.px - p.px) * e;
          const y = p.py + (sv.py - p.py) * e;
          drawGlow(sprite.signal, x, y, p.pf * 1.1, 0.85);
        }
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.globalAlpha = 1;
    }

    // ---- sizing, visibility, and the single RAF loop ----
    let dpr = 1;
    function resize() {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      cam.w = w;
      cam.h = h;
      cam.cx = w / 2;
      cam.cy = h * 0.52;
      cam.focal = Math.min(w, h) * 1.62; // the ring spans ~70% of the short edge
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildSky(w, h);
      dirty = true;
    }
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    let running = true;
    let raf = 0;
    let inView = true;
    let lastNow = performance.now();

    const io = new IntersectionObserver((entries) => {
      const was = inView;
      inView = entries[0].isIntersecting;
      if (inView && !was) wake();
    });
    io.observe(container);

    function onVis() {
      if (!document.hidden) wake();
    }
    document.addEventListener("visibilitychange", onVis);

    function wake() {
      if (!running || raf !== 0 || !inView || document.hidden) return;
      lastNow = performance.now();
      raf = requestAnimationFrame(frame);
    }

    function frame(now: number) {
      if (!running) return;
      if (!inView || document.hidden) {
        raf = 0; // off-screen or background tab: the loop sleeps until wake()
        return;
      }
      tick(now);
      raf = requestAnimationFrame(frame);
    }

    if (reducedMotion) {
      // settle the springs once, paint the settled frame — dragging still works
      buildSkills();
      builtSkillsKey = skillsKeyRef.current;
      syncStudents();
      syncStorms();
      syncSkillVisuals();
      syncMembers();
      tick(performance.now());
      dirty = false;
    }
    raf = requestAnimationFrame(frame);

    // ---- teardown: canvas-2D owns nothing on the GPU — just unlisten ----
    return () => {
      running = false;
      if (raf !== 0) cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("click", onClick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- tooltip content derives from props so it stays fresh as the snapshot moves ----
  const hoveredStudent = hovered?.kind === "student" ? students.find((s) => s.id === hovered.id) ?? null : null;
  let weakestLabel = "—";
  let hoveredAvg = 0.4;
  if (hoveredStudent) {
    let worst = Infinity;
    let sum = 0;
    let n = 0;
    for (const sk of skillList) {
      const m = hoveredStudent.mastery[sk.id];
      if (typeof m === "number" && isFinite(m)) {
        sum += m;
        n++;
        if (m < worst) {
          worst = m;
          weakestLabel = sk.label;
        }
      }
    }
    hoveredAvg = n > 0 ? sum / n : 0.4;
  }
  let hoveredSkillPct = -1;
  if (hovered?.kind === "skill") {
    const sid = skillList[hovered.index]?.id;
    if (sid) {
      let sum = 0;
      let n = 0;
      for (const st of students) {
        const m = st.mastery[sid];
        if (typeof m === "number" && isFinite(m)) {
          sum += m;
          n++;
        }
      }
      hoveredSkillPct = n > 0 ? Math.round((sum / n) * 100) : -1;
    }
  }
  const cw = containerRef.current?.clientWidth ?? 480;
  const ch = containerRef.current?.clientHeight ?? 430;
  const tipX = hovered ? Math.min(Math.max(hovered.x + 14, 8), Math.max(cw - 200, 8)) : 8;
  const tipY = hovered ? Math.min(Math.max(hovered.y + 12, 8), Math.max(ch - 92, 8)) : 8;

  return (
    <div ref={containerRef} className="relative w-full h-full">
      <canvas
        ref={canvasRef}
        className="absolute inset-0"
        role="img"
        aria-label={`Knowledge map: ${students.length} students across ${skillList.length} skills, ${storms.length} active storms. Student dots are pulled toward the skills they have not mastered; storm clouds ring the skills they poison.`}
      />
      {hovered?.kind === "student" && hoveredStudent && (
        <div
          className="hud-tip pointer-events-none absolute z-10 rounded-md border border-strongline bg-panel px-2.5 py-2"
          style={{ left: tipX, top: tipY }}
        >
          <div className="min-w-[150px]">
            <div className="flex items-center justify-between gap-3">
              <p className="mono text-[11px] font-medium text-ink">{hoveredStudent.name}</p>
              {hoveredStudent.live && (
                <span className="mono rounded border border-signal/40 bg-signal/10 px-1.5 py-0.5 text-[10px] text-signal">LIVE</span>
              )}
            </div>
            <p className="mono mt-1 text-[10px] text-dim">
              weakest · <span className="text-ink">{weakestLabel}</span> · mastery{" "}
              <span style={{ color: masteryCss(hoveredAvg) }}>{Math.round(hoveredAvg * 100)}%</span>
            </p>
          </div>
        </div>
      )}
      {hovered?.kind === "skill" && (
        <div
          className="hud-tip pointer-events-none absolute z-10 rounded-md border border-strongline bg-panel px-2.5 py-2"
          style={{ left: tipX, top: tipY }}
        >
          <div className="min-w-[150px]">
            <p className="mono text-[11px] font-medium text-ink">{skillList[hovered.index]?.label ?? ""}</p>
            <p className="mono mt-1 text-[10px] text-dim">
              class mastery ·{" "}
              <span style={{ color: hoveredSkillPct >= 0 ? masteryCss(hoveredSkillPct / 100) : undefined }}>
                {hoveredSkillPct >= 0 ? `${hoveredSkillPct}%` : "no data"}
              </span>
            </p>
          </div>
        </div>
      )}
      <div className="pointer-events-none absolute left-2.5 top-2 z-10">
        <p className="mono text-[10px] tracking-[0.14em] text-faint">DRAG ROTATE · SCROLL ZOOM</p>
        <p className="mono mt-1 text-[10px] tracking-[0.08em] text-faint">
          {students.length} STUDENTS · {storms.length} STORMS{wave >= 2 ? " · WAVE 2" : ""}
        </p>
      </div>
      <div className="pointer-events-none absolute bottom-2 right-2.5 z-10">
        <span className="mono rounded border border-subline bg-panel/70 px-1.5 py-0.5 text-[10px] tracking-[0.14em] text-faint">
          2D FALLBACK
        </span>
      </div>
    </div>
  );
}
