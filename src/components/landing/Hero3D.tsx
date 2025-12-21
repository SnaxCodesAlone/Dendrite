"use client";

import { useEffect, useRef } from "react";

/* ============================================================================
 * Hero3D — the landing hero's "synapse field".
 *
 * Pure canvas 2D (WebGL-free): ~90 depth-layered nodes joined by k-nearest
 * edges, with signal pulses walking the graph forever. A pulse flares the
 * edge it crosses and flashes the node it lands on; the whole field leans a
 * few pixels with the cursor (depth-weighted, camera-ish). One rAF loop,
 * DPR capped at 1.5, paused offscreen and under prefers-reduced-motion
 * (which gets a composed static frame). Cyan / violet / lime on the page's
 * #05070F floor — the canvas itself stays transparent.
 * ========================================================================== */

const SEED = 7140; // frozen field — same constellation on every load
const NODE_COUNT = 90;
const PULSE_COUNT = 20;
const DPR_CAP = 1.5;
const PARALLAX_PX = 16; // max cursor lean, at the nearest depth

const TONE_RGB = ["34, 211, 238", "139, 92, 246", "163, 230, 53"] as const; // cyan · violet · lime
const EDGE_RGB = "125, 145, 255"; // indigo hairline

type Tone = 0 | 1 | 2;

interface FieldNode {
  x: number; // normalized, ~[-0.63, 0.63]
  y: number; // normalized, ~[-0.5, 0.5]
  z: number; // depth 0..1 — buys size, alpha and parallax
  r: number; // base glow scale
  tone: Tone;
  phase: number; // breathing offset
  energy: number; // 0..1 — flash on pulse arrival, decays
}

interface FieldEdge {
  a: number;
  b: number;
  flare: number; // 0..1 — lit while a pulse crosses, decays
  tone: Tone; // the color of the last pulse that crossed
}

interface Pulse {
  edge: number;
  forward: boolean; // a→b, else b→a
  t: number; // 0..1 along the edge
  v: number; // px per second
  tone: Tone;
}

/** mulberry32 — small, fast, seeded: the field is deterministic. */
function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A radial glow baked into a small canvas — no image assets, no shadowBlur. */
function makeGlow(rgb: string, hot: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  if (g) {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, `rgba(255,255,255,${hot})`);
    grad.addColorStop(0.22, `rgba(${rgb},0.85)`);
    grad.addColorStop(0.5, `rgba(${rgb},0.26)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  return c;
}

/** Scatter the field: elliptical spread with a quieter core (the headline lives there), min-distance spacing. */
function buildField(rng: () => number) {
  const nodes: FieldNode[] = [];
  let guard = 0;
  while (nodes.length < NODE_COUNT && guard++ < 20000) {
    const x = (rng() * 2 - 1) * 0.63;
    const y = (rng() * 2 - 1) * 0.5;
    const rn = Math.hypot(x / 0.63, y / 0.5);
    if (rn > 1) continue;
    if (rng() > 0.45 + 0.55 * Math.min(1, rn / 0.5)) continue; // thin the center
    let spaced = true;
    for (const n of nodes) {
      if (Math.hypot((n.x - x) * 1.45, n.y - y) < 0.075) {
        spaced = false;
        break;
      }
    }
    if (!spaced) continue;
    const roll = rng();
    nodes.push({
      x,
      y,
      z: 0.25 + 0.75 * rng(),
      r: 1.3 + rng() * 2.1,
      tone: roll < 0.62 ? 0 : roll < 0.93 ? 1 : 2,
      phase: rng() * Math.PI * 2,
      energy: 0,
    });
  }

  // k-nearest edges (k = 2-3, deduped) — the pulses walk this graph
  const seen = new Set<string>();
  const edges: FieldEdge[] = [];
  const adjacency: number[][] = nodes.map(() => []);
  const link = (a: number, b: number) => {
    if (a === b) return;
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (seen.has(key)) return;
    seen.add(key);
    const idx = edges.length;
    edges.push({ a, b, flare: 0, tone: 0 });
    adjacency[a].push(idx);
    adjacency[b].push(idx);
  };
  for (let i = 0; i < nodes.length; i++) {
    const near = nodes
      .map((n, j) => ({ j, d: Math.hypot((n.x - nodes[i].x) * 1.45, n.y - nodes[i].y) }))
      .filter((o) => o.j !== i)
      .sort((p, q) => p.d - q.d);
    const k = 2 + (rng() < 0.5 ? 1 : 0);
    for (let m = 0; m < k && m < near.length; m++) link(i, near[m].j);
  }
  return { nodes, edges, adjacency };
}

export default function Hero3D({ className = "" }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    // canvas created per-mount (not JSX) so a strict-mode remount starts clean
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "display:block;width:100%;height:100%;";
    host.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      canvas.remove(); // no 2D context — the hero quietly keeps its page floor
      return;
    }

    const rng = mulberry32(SEED);
    const { nodes, edges, adjacency } = buildField(rng);
    const sprites = TONE_RGB.map((rgb, i) => makeGlow(rgb, i === 2 ? 0.95 : 0.9));
    const pulseSprite = makeGlow(TONE_RGB[0], 1); // signal pulses burn hot

    const sx = new Float64Array(nodes.length); // per-frame screen positions
    const sy = new Float64Array(nodes.length);

    // pulses seeded mid-edge — the field is already firing on the first frame
    const pulses: Pulse[] = [];
    for (let i = 0; i < PULSE_COUNT; i++) {
      const roll = rng();
      pulses.push({
        edge: Math.floor(rng() * edges.length),
        forward: rng() < 0.5,
        t: 0.1 + rng() * 0.8,
        v: 46 + rng() * 46,
        tone: roll < 0.68 ? 0 : roll < 0.88 ? 1 : 2,
      });
    }

    let W = 0;
    let H = 0;
    const resize = () => {
      W = Math.max(1, host.clientWidth);
      H = Math.max(1, host.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    // cursor parallax — eased toward the pointer, drifting on its own when idle
    let tx = 0;
    let ty = 0;
    let px = 0;
    let py = 0;
    let hasPointer = false;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const draw = (time: number) => {
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 1;

      // node screen positions — depth buys size AND parallax (near layers lean more)
      const cx = W / 2;
      const cy = H / 2;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const depth = 0.35 + n.z * 0.65;
        sx[i] = cx + n.x * W * 0.78 + px * depth;
        sy[i] = cy + n.y * H * 0.82 + py * depth;
      }

      // base hairlines — one path, one stroke
      ctx.strokeStyle = `rgba(${EDGE_RGB},0.15)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const e of edges) {
        ctx.moveTo(sx[e.a], sy[e.a]);
        ctx.lineTo(sx[e.b], sy[e.b]);
      }
      ctx.stroke();

      // flaring edges — only the ones a pulse recently crossed
      for (const e of edges) {
        if (e.flare < 0.02) continue;
        ctx.globalAlpha = Math.min(0.85, e.flare * 0.7);
        ctx.strokeStyle = `rgba(${TONE_RGB[e.tone]},1)`;
        ctx.beginPath();
        ctx.moveTo(sx[e.a], sy[e.a]);
        ctx.lineTo(sx[e.b], sy[e.b]);
        ctx.stroke();
      }

      // nodes — pre-baked glow sprites, breathing; arrival flashes stacked on top
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const breathe =
          n.tone === 2
            ? 0.62 + 0.38 * Math.sin(time * 1.6 + n.phase) // lime synapses breathe hard
            : 0.82 + 0.18 * Math.sin(time * 0.7 + n.phase);
        const glow = (5.5 + n.z * 5) * (1 + n.energy * 1.15) * (n.tone === 2 ? 1.25 : 1);
        ctx.globalAlpha = Math.min(1, (0.3 + n.z * 0.26) * breathe + n.energy * 0.6);
        ctx.drawImage(sprites[n.tone], sx[i] - glow, sy[i] - glow, glow * 2, glow * 2);
      }

      // pulses — comet head + short trail, dark at the nodes, blazing mid-edge
      for (const p of pulses) {
        const e = edges[p.edge];
        const a = p.forward ? e.a : e.b;
        const b = p.forward ? e.b : e.a;
        const env = Math.sin(Math.PI * p.t);
        e.flare = Math.max(e.flare, env);
        e.tone = p.tone;
        for (let k = 2; k >= 0; k--) {
          const tt = p.t - k * 0.075;
          if (tt <= 0 || tt >= 1) continue;
          const x = sx[a] + (sx[b] - sx[a]) * tt;
          const y = sy[a] + (sy[b] - sy[a]) * tt;
          const r = k === 0 ? 7.5 : k === 1 ? 5.5 : 4;
          ctx.globalAlpha = (k === 0 ? 0.95 : k === 1 ? 0.4 : 0.18) * env;
          ctx.drawImage(pulseSprite, x - r, y - r, r * 2, r * 2);
        }
      }
      ctx.globalAlpha = 1;
    };

    const step = (dt: number) => {
      for (const n of nodes) n.energy *= Math.exp(-2.4 * dt);
      for (const e of edges) e.flare *= Math.exp(-3.4 * dt);
      for (const p of pulses) {
        const e = edges[p.edge];
        const a = p.forward ? e.a : e.b;
        const b = p.forward ? e.b : e.a;
        const len = Math.hypot(sx[a] - sx[b], sy[a] - sy[b]) || 1;
        p.t += (p.v * dt) / len;
        if (p.t >= 1) {
          nodes[b].energy = 1; // arrival flash
          // continue along a NEW connected edge when the graph allows
          const nbrs = adjacency[b];
          let k = Math.floor(Math.random() * nbrs.length);
          if (nbrs.length > 1 && nbrs[k] === p.edge) k = (k + 1) % nbrs.length;
          p.edge = nbrs[k];
          p.forward = edges[p.edge].a === b;
          p.t = 0;
        }
      }
    };

    let raf = 0;
    let last = 0;
    let elapsed = 0;
    let inView = true;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      elapsed += dt;

      // eased parallax — toward the cursor, or a slow autonomous sway
      const gx = hasPointer ? tx : Math.sin(elapsed * 0.12) * 0.35;
      const gy = hasPointer ? ty : Math.cos(elapsed * 0.09) * 0.3;
      px += (gx * PARALLAX_PX - px) * Math.min(1, dt * 3);
      py += (gy * PARALLAX_PX - py) * Math.min(1, dt * 3);

      draw(elapsed);
      step(dt);
    };

    const start = () => {
      if (raf === 0 && inView && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    const stop = () => {
      if (raf !== 0) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    resize();
    draw(0); // the field paints alive — no waiting on the loop

    let onPointer: ((e: PointerEvent) => void) | null = null;
    let onVisibility: (() => void) | null = null;
    let io: IntersectionObserver | null = null;

    if (!reduced) {
      onPointer = (e: PointerEvent) => {
        hasPointer = true;
        tx = (e.clientX / window.innerWidth) * 2 - 1;
        ty = -((e.clientY / window.innerHeight) * 2 - 1);
      };
      window.addEventListener("pointermove", onPointer, { passive: true });
      onVisibility = () => {
        if (document.hidden) stop();
        else start();
      };
      document.addEventListener("visibilitychange", onVisibility);
      // off-screen: the loop sleeps until the hero scrolls back into view
      io = new IntersectionObserver((entries) => {
        inView = entries[0].isIntersecting;
        if (inView) start();
        else stop();
      });
      io.observe(canvas);
      start();
    }

    const ro = new ResizeObserver(() => {
      resize();
      if (reduced) draw(0);
    });
    ro.observe(host);

    return () => {
      stop();
      ro.disconnect();
      io?.disconnect();
      if (onPointer) window.removeEventListener("pointermove", onPointer);
      if (onVisibility) document.removeEventListener("visibilitychange", onVisibility);
      canvas.remove(); // the imperative canvas never outlives the host
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`}
    />
  );
}
