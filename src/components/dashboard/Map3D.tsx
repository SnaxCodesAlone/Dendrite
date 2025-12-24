"use client";

/**
 * Map3D — the Knowledge Map as a full WebGL mission control.
 *
 * Scene graph
 *   ├─ sky: 350 additive shader points with per-point twinkle + 2 faint
 *   │  indigo/purple nebula sprites far behind (no external assets)
 *   ├─ floor: subtle polar grid (rings + spokes) and a rotating radar sweep
 *   │  that only wakes while `scanning` streams in
 *   ├─ skill ring (radius 9): per skill a wireframe icosahedron (accent) around
 *   │  an inner core sphere colored by class-average mastery, an additive glow
 *   │  halo, a canvas label sprite, and a slim gradient light beam that drops
 *   │  to the floor; nodes bob on individual sine phases
 *   ├─ storms: one red-orange point cloud per storm, swirling around the skill
 *   │  it poisons — radius ∝ size, opacity ∝ severity
 *   ├─ students: pooled instanced spheres (cap 120) with spring physics that
 *   │  pull each particle toward its WEAKEST skill (force ∝ 1 − mastery);
 *   │  wave 2 flips every target to the STRONGEST skill with a ~70-frame
 *   │  spring surge — the healing migration — and flashes the cores green
 *   │  once it lands; live students wear a pulsing signal-lime ring
 *   └─ traffic: faint indigo connection lines (signal lime when focused) and
 *      up to 24 recycled bright pulses riding student→skill lines
 *
 * Engine notes: one RAF loop, paused offscreen (IntersectionObserver) and on
 * document.hidden; instanced students + typed-array hot paths mean zero
 * per-frame allocations; every geometry/material/texture is disposed on
 * unmount. prefers-reduced-motion runs CALM, not frozen: ambient time flows at
 * ~1/3 speed, the scanning radar + live rings keep signalling, while camera
 * auto-rotate and idle bob stay off. No WebGL (or context death) → the 2D
 * KnowledgeMap takes over with the same interaction contract. Orbiting is
 * always allowed. Interaction contract matches KnowledgeMap:
 * click a student selects the student, click a skill selects its worst storm,
 * empty space clears the selection, hover shows a tooltip.
 *
 * Load discipline (why it never janks): three is imported by name so the
 * bundler tree-shakes the 600KB module down to what this scene uses, and the
 * scene itself wakes in budgeted chunks — floor + skill cores paint first,
 * the renderer is warmed with one pre-render, then the canvas fades in;
 * the sky, then students/storms, then traffic/labels each land on their
 * own frame, drained one chunk at a time inside the single RAF loop.
 */
import { useEffect, useRef, useState } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Quaternion,
  Raycaster,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { Intersection, Material, Object3D, Texture } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import KnowledgeMap from "./KnowledgeMap";
import { applyPerfDeck, isSoftwareRaster } from "@/lib/perf/deckPerf";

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
  students?: { studentId: string }[];
}

// ---- plain-value constants; THREE itself only wakes inside the effect ----
const DEFAULT_SKILLS = [
  { id: "s1-simplify", label: "SIMPLIFY" },
  { id: "s2-add-unlike", label: "ADD UNLIKE" },
  { id: "s3-multiply", label: "MULTIPLY" },
  { id: "s4-divide", label: "DIVIDE" },
  { id: "s5-compare", label: "COMPARE" },
];

const STAR_COUNT = 350; // deep-enough sky; the 800-star field cost more to upload than it read

const PULSE_MAX = 24; // recycled link-pulse dots — hard perf ceiling
const MAX_STUDENTS = 120; // particle pool cap
const RING_R = 9; // skill ring radius
const FLOOR_Y = -6;
const MIGRATE_FRAMES = 70; // wave-2 healing surge, in frames

const OK_HEX = 0x59d499;
const WARN_HEX = 0xffc531;
const BAD_HEX = 0xff6363;
const SIGNAL_HEX = 0xe4f222;
const ACCENT_HEX = 0x6e7bf2;
const STORM_HEX = 0xff7a50; // red-orange — the color of a poison cloud
const NO_DATA_HEX = 0x85878e;
const ACCENT_RGB = [0x6e / 255, 0x7b / 255, 0xf2 / 255];
const SIGNAL_RGB = [0xe4 / 255, 0xf2 / 255, 0x22 / 255];

function masteryHex(m: number) {
  return m >= 0.7 ? OK_HEX : m >= 0.4 ? WARN_HEX : BAD_HEX;
}
function masteryCss(m: number) {
  return m >= 0.7 ? "#59D499" : m >= 0.4 ? "#FFC531" : "#FF6363";
}
function masteryRgbStr(m: number) {
  return m >= 0.7 ? "89,212,153" : m >= 0.4 ? "255,197,49" : "255,99,99";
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

export default function Map3D({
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
  /** WebGL unavailable/lost → degrade to the canvas-2D map (same contract) */
  const [glDead, setGlDead] = useState(false);
  const glDeadRef = useRef(false);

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

    // ---- renderer (transparent — the dark panel behind is the sky) ----
    let engine: WebGLRenderer;
    const dprCap = Math.min(window.devicePixelRatio || 1, 1.5);
    try {
      // msaa on top of a >1 device ratio smooths the same pixels twice — skip it there
      engine = new WebGLRenderer({ canvas, antialias: dprCap <= 1, alpha: true });
    } catch {
      // no WebGL2 here (three dropped WebGL1) — swap in the 2D map, never a dark panel
      glDeadRef.current = true;
      setGlDead(true);
      return;
    }
    engine.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); // retina capped — 2× cost buys nothing here
    engine.setClearColor(0x000000, 0);

    // swiftshader-class rasterizers paint this scene at single-digit fps — hand the
    // stage to the 2d engine and drop the page's blur effects instead of crawling
    if (isSoftwareRaster(engine.getContext())) {
      engine.dispose();
      applyPerfDeck();
      glDeadRef.current = true;
      setGlDead(true);
      return;
    }

    const scene = new Scene();
    const camera = new PerspectiveCamera(50, 1, 0.1, 400);
    camera.position.set(0, 13, 24);
    camera.lookAt(0, 0, 0);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    controls.autoRotate = !reducedMotion;
    controls.autoRotateSpeed = 0.5;
    controls.minDistance = 12;
    controls.maxDistance = 42;
    controls.maxPolarAngle = 1.45;
    controls.target.set(0, 0, 0);

    // canvas ctx.font can't resolve CSS custom properties — probe the mono stack
    const probe = document.createElement("div");
    probe.className = "mono";
    probe.style.display = "none";
    document.body.appendChild(probe);
    const monoStack = getComputedStyle(probe).fontFamily || "ui-monospace, monospace";
    probe.remove();

    // ---- procedural textures (canvas-drawn; nothing external) ----
    function makeRadialTexture(size: number, stops: [number, string][]): CanvasTexture {
      const cnv = document.createElement("canvas");
      cnv.width = cnv.height = size;
      const g = cnv.getContext("2d")!;
      const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      for (const [stop, color] of stops) grad.addColorStop(stop, color);
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      return new CanvasTexture(cnv);
    }
    const glowTex = makeRadialTexture(128, [
      [0, "rgba(255,255,255,1)"],
      [0.22, "rgba(255,255,255,0.55)"],
      [0.55, "rgba(255,255,255,0.12)"],
      [1, "rgba(255,255,255,0)"],
    ]);
    const stormTex = makeRadialTexture(64, [
      [0, "rgba(255,255,255,0.95)"],
      [0.4, "rgba(255,255,255,0.25)"],
      [1, "rgba(255,255,255,0)"],
    ]);
    const ringCnv = document.createElement("canvas");
    ringCnv.width = ringCnv.height = 128;
    {
      const g = ringCnv.getContext("2d")!;
      const c = 64;
      g.strokeStyle = "rgba(255,255,255,0.22)";
      g.lineWidth = 10;
      g.beginPath();
      g.arc(c, c, 50, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = "rgba(255,255,255,1)";
      g.lineWidth = 4;
      g.beginPath();
      g.arc(c, c, 50, 0, Math.PI * 2);
      g.stroke();
    }
    const ringTex = new CanvasTexture(ringCnv);
    const beamTex = (() => {
      // bright at the node, fading to nothing at the floor
      const cnv = document.createElement("canvas");
      cnv.width = 32;
      cnv.height = 256;
      const g = cnv.getContext("2d")!;
      const grad = g.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, "rgba(255,255,255,0.9)");
      grad.addColorStop(0.3, "rgba(255,255,255,0.3)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 32, 256);
      return new CanvasTexture(cnv);
    })();

    // ---- staged build: the scene wakes in budgeted chunks, never one block ----
    // chunk 1 (sync, below): floor + skill cores + empty pools → one warm
    //   pre-render, then the canvas fades in; the remaining chunks drain
    //   one per frame from buildQueue (see the staged wake-up at the bottom).
    let builtSkillsKey = "";
    let starMat: ShaderMaterial | null = null;
    let starsPts: Points | null = null;
    let nebulae: Group | null = null;
    let sweep: Mesh<CircleGeometry, MeshBasicMaterial> | null = null;

    // adaptive quality: a real-but-weak gpu sheds decoration tiers instead of
    // crawling — the read never depended on nebulae, beams, or traffic
    let quality = 0;
    let emaDt = 16.7; // smoothed frame cost, ms
    let warmupUntil = performance.now() + 3000; // shader compiles lie about steady state
    let tierLockUntil = 0;
    let badgeEl: HTMLElement | null = null; // telemetry written straight to the dom at 2hz
    let badgeAt = 0;

    // ---- sky + sweep (chunk 2): the 140-stroke sweep texture and the star
    // shader compile are exactly the kind of first-frame jank we defer ----
    function buildSky() {
      const starGeo = new BufferGeometry();
      const starPos = new Float32Array(STAR_COUNT * 3);
      const starSize = new Float32Array(STAR_COUNT);
      const starPhase = new Float32Array(STAR_COUNT);
      for (let i = 0; i < STAR_COUNT; i++) {
        const r = 55 + Math.random() * 95;
        const u = Math.random() * 2 - 1;
        const phi = Math.random() * Math.PI * 2;
        const s = Math.sqrt(1 - u * u);
        starPos[i * 3] = Math.cos(phi) * s * r;
        starPos[i * 3 + 1] = u * r;
        starPos[i * 3 + 2] = Math.sin(phi) * s * r;
        starSize[i] = 0.5 + Math.random();
        starPhase[i] = Math.random() * Math.PI * 2;
      }
      starGeo.setAttribute("position", new BufferAttribute(starPos, 3));
      starGeo.setAttribute("aSize", new BufferAttribute(starSize, 1));
      starGeo.setAttribute("aPhase", new BufferAttribute(starPhase, 1));
      starMat = new ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        vertexShader: `
          attribute float aSize;
          attribute float aPhase;
          uniform float uTime;
          varying float vTw;
          void main() {
            vTw = 0.55 + 0.45 * sin(uTime * 1.35 + aPhase);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aSize * (320.0 / -mv.z);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          varying float vTw;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            float a = smoothstep(0.5, 0.05, d) * vTw;
            gl_FragColor = vec4(0.93, 0.95, 1.0, a);
          }`,
      });
      const stars = new Points(starGeo, starMat);
      stars.frustumCulled = false; // full-sky shell — never cull
      scene.add(stars);
      starsPts = stars;
      const nebGroup = new Group();
      for (const n of [
        { x: -34, y: 8, z: -78, s: 110, c: 0x6e7bf2 },
        { x: 30, y: -6, z: -84, s: 130, c: 0x8b5cf6 },
      ]) { // two nebulae carry the depth cue; the third read as noise
        const nebMat = new SpriteMaterial({
          map: glowTex,
          color: n.c,
          transparent: true,
          opacity: 0.05,
          blending: AdditiveBlending,
          depthWrite: false,
        });
        const neb = new Sprite(nebMat);
        neb.position.set(n.x, n.y, n.z);
        neb.scale.set(n.s, n.s, 1);
        nebGroup.add(neb);
      }
      scene.add(nebGroup);
      nebulae = nebGroup;
      const sweepTex = (() => {
        const size = 256;
        const cnv = document.createElement("canvas");
        cnv.width = cnv.height = size;
        const g = cnv.getContext("2d")!;
        const c = size / 2;
        const steps = 140; // a wedge of fading radii = a radar afterglow
        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * Math.PI * 0.55;
          g.strokeStyle = `rgba(255,255,255,${(Math.pow(1 - i / steps, 2) * 0.85).toFixed(3)})`;
          g.lineWidth = 4;
          g.beginPath();
          g.moveTo(c, c);
          g.lineTo(c + Math.cos(a) * size, c + Math.sin(a) * size);
          g.stroke();
        }
        const tex = new CanvasTexture(cnv);
        tex.colorSpace = SRGBColorSpace;
        return tex;
      })();
      const sweepGeo = new CircleGeometry(18.5, 48);
      sweepGeo.rotateX(-Math.PI / 2);
      sweep = new Mesh(
        sweepGeo,
        new MeshBasicMaterial({
          map: sweepTex,
          color: ACCENT_HEX,
          transparent: true,
          opacity: 0.45,
          blending: AdditiveBlending,
          depthWrite: false,
          side: DoubleSide,
        })
      );
      sweep.position.y = FLOOR_Y + 0.15;
      sweep.visible = false;
      scene.add(sweep);
    }

    // ---- floor: a faint polar grid + the scan radar sweep ----
    const gridGeo = new BufferGeometry();
    {
      const verts: number[] = [];
      for (const r of [4.5, 9, 13.5, 18]) {
        for (let i = 0; i < 72; i++) {
          const a0 = (i / 72) * Math.PI * 2;
          const a1 = ((i + 1) / 72) * Math.PI * 2;
          verts.push(Math.cos(a0) * r, FLOOR_Y, Math.sin(a0) * r, Math.cos(a1) * r, FLOOR_Y, Math.sin(a1) * r);
        }
      }
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        verts.push(Math.cos(a) * 2, FLOOR_Y, Math.sin(a) * 2, Math.cos(a) * 18, FLOOR_Y, Math.sin(a) * 18);
      }
      gridGeo.setAttribute("position", new Float32BufferAttribute(verts, 3));
    }
    scene.add(
      new LineSegments(
        gridGeo,
        new LineBasicMaterial({ color: 0x23262e, transparent: true, opacity: 0.5 })
      )
    );

    // ---- shared geometries ----
    const shellGeo = new IcosahedronGeometry(1.05, 1);
    const coreGeo = new SphereGeometry(0.5, 20, 14);
    const studentGeo = new SphereGeometry(0.28, 14, 10);
    const beamGeo = new CylinderGeometry(0.22, 0.22, 1, 10, 1, true);

    // ---- skill nodes ----
    type SkillVis = {
      id: string;
      label: string;
      group: Group;
      shell: Mesh<IcosahedronGeometry, MeshBasicMaterial>;
      shellMat: MeshBasicMaterial;
      core: Mesh<SphereGeometry, MeshBasicMaterial>;
      coreMat: MeshBasicMaterial;
      glowMat: SpriteMaterial;
      beam: Mesh<CylinderGeometry, MeshBasicMaterial>;
      beamMat: MeshBasicMaterial;
      labelCtx: CanvasRenderingContext2D | null; // null until the last build chunk attaches the sprite
      labelTex: CanvasTexture | null;
      labelMat: SpriteMaterial | null;
      baseY: number;
      avg: number; // class-average mastery, -1 = not observed
      avgPct: number;
    };
    const skillsGroup = new Group();
    scene.add(skillsGroup);
    let skillVis: SkillVis[] = [];
    const skillIdxById = new Map<string, number>();
    let skillPosArr = new Float32Array(0);

    const stormsBySkill = new Map<number, MapStorm[]>();
    type Halo = {
      pts: Points<BufferGeometry, PointsMaterial>;
      mat: PointsMaterial;
      stormId: string;
      skillIdx: number;
      baseOpacity: number;
      phase: number;
      rotSpeed: number;
    };
    let halos: Halo[] = [];

    // raycast targets (student instances + skill shells only)
    const rayTargets: Object3D[] = [];
    function rebuildRayTargets() {
      rayTargets.length = 0;
      rayTargets.push(studentMesh);
      for (const sv of skillVis) rayTargets.push(sv.shell);
    }

    function drawSkillLabel(ctx: CanvasRenderingContext2D, label: string, pct: number) {
      ctx.clearRect(0, 0, 512, 256);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      // dark halo behind the glyphs so labels read against the starfield
      ctx.shadowColor = "rgba(4,5,7,0.85)";
      ctx.shadowBlur = 14;
      ctx.font = `600 46px ${monoStack}`;
      ctx.fillStyle = "rgba(245,246,248,0.95)";
      ctx.fillText(label, 256, 92);
      ctx.font = `600 40px ${monoStack}`;
      if (pct >= 0) {
        ctx.fillStyle = `rgba(${masteryRgbStr(pct / 100)},0.95)`;
        ctx.fillText(`${pct}%`, 256, 172);
      } else {
        ctx.fillStyle = "rgba(133,135,142,0.85)";
        ctx.fillText("—", 256, 172);
      }
    }

    // the echo ring rides the selected storm's skill node
    const echoRingMat = new SpriteMaterial({
      map: ringTex,
      color: ACCENT_HEX,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      opacity: 0.8,
    });
    const echoRing = new Sprite(echoRingMat);
    echoRing.visible = false;

    // labels are the priciest per-node asset (a 512×256 canvas + texture upload
    // each) — while the scene is cold they wait for the last build chunk
    let labelsReady = false;
    function makeLabelSprite(group: Group) {
      const labelCanvas = document.createElement("canvas");
      labelCanvas.width = 512;
      labelCanvas.height = 256;
      const labelCtx = labelCanvas.getContext("2d")!;
      const labelTex = new CanvasTexture(labelCanvas);
      labelTex.colorSpace = SRGBColorSpace;
      const labelMat = new SpriteMaterial({ map: labelTex, transparent: true, depthWrite: false });
      const label = new Sprite(labelMat);
      label.scale.set(6.8, 3.4, 1);
      label.position.y = -2.5;
      group.add(label);
      return { labelCtx, labelTex, labelMat };
    }
    function attachSkillLabels() {
      if (labelsReady) return;
      labelsReady = true;
      for (const sv of skillVis) {
        if (sv.labelTex) continue;
        ({ labelCtx: sv.labelCtx, labelTex: sv.labelTex, labelMat: sv.labelMat } = makeLabelSprite(sv.group));
      }
    }

    function buildSkills() {
      for (const sv of skillVis) {
        skillsGroup.remove(sv.group);
        scene.remove(sv.beam);
        sv.shellMat.dispose();
        sv.coreMat.dispose();
        sv.glowMat.dispose();
        sv.beamMat.dispose();
        sv.labelMat?.dispose();
        sv.labelTex?.dispose();
      }
      skillVis = [];
      for (const h of halos) {
        h.pts.parent?.remove(h.pts);
        h.pts.geometry.dispose();
        h.mat.dispose();
      }
      halos = [];
      stormsBySkill.clear();
      echoRing.parent?.remove(echoRing);
      echoRing.visible = false;

      const list = skillsRef.current;
      list.forEach((s, i) => skillIdxById.set(s.id, i));
      skillPosArr = new Float32Array(list.length * 3);
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const a = (i / list.length) * Math.PI * 2 - Math.PI / 2;
        const baseY = Math.sin(i * 2.1) * 0.9; // the ring floats, slightly off-plane
        const group = new Group();
        group.position.set(Math.cos(a) * RING_R, baseY, Math.sin(a) * RING_R);

        const shellMat = new MeshBasicMaterial({
          color: ACCENT_HEX,
          wireframe: true,
          transparent: true,
          opacity: 0.35,
          depthWrite: false,
        });
        const shell = new Mesh(shellGeo, shellMat);
        shell.userData.skillIdx = i;

        const coreMat = new MeshBasicMaterial({ color: ACCENT_HEX });
        const core = new Mesh(coreGeo, coreMat);

        const glowMat = new SpriteMaterial({
          map: glowTex,
          color: ACCENT_HEX,
          transparent: true,
          opacity: 0.5,
          blending: AdditiveBlending,
          depthWrite: false,
        });
        const glow = new Sprite(glowMat);
        glow.scale.set(3.3, 3.3, 1);

        let labelCtx: CanvasRenderingContext2D | null = null;
        let labelTex: CanvasTexture | null = null;
        let labelMat: SpriteMaterial | null = null;
        if (labelsReady) ({ labelCtx, labelTex, labelMat } = makeLabelSprite(group));

        group.add(shell);
        group.add(core);
        group.add(glow);
        skillsGroup.add(group);

        const beamMat = new MeshBasicMaterial({
          map: beamTex,
          color: ACCENT_HEX,
          transparent: true,
          opacity: 0.3,
          blending: AdditiveBlending,
          depthWrite: false,
          side: DoubleSide,
        });
        const beam = new Mesh(beamGeo, beamMat);
        beam.visible = quality < 2; // a tier-2 rebuild keeps the shed decorations shed
        scene.add(beam);

        skillVis.push({
          id: s.id,
          label: s.label,
          group,
          shell,
          shellMat,
          core,
          coreMat,
          glowMat,
          beam,
          beamMat,
          labelCtx,
          labelTex,
          labelMat,
          baseY,
          avg: -1,
          avgPct: -999, // forces a first label draw
        });
        skillPosArr[i * 3] = group.position.x;
        skillPosArr[i * 3 + 1] = baseY;
        skillPosArr[i * 3 + 2] = group.position.z;
      }
      rebuildRayTargets();
      lastStudents = null; // particles must re-map their skill indices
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
        const pct = sv.avg < 0 ? -1 : Math.round(sv.avg * 100);
        if (pct !== sv.avgPct) {
          sv.avgPct = pct;
          if (sv.labelCtx && sv.labelTex) {
            drawSkillLabel(sv.labelCtx, sv.label, pct);
            sv.labelTex.needsUpdate = true;
          }
        }
      }
    }

    function syncStorms() {
      const list = dataRef.current.storms;
      lastStorms = list;
      stormsChanged = true;
      for (const h of halos) {
        h.pts.parent?.remove(h.pts);
        h.pts.geometry.dispose();
        h.mat.dispose();
      }
      halos = [];
      stormsBySkill.clear();
      for (const s of list) {
        const idx = skillIdxById.get(s.skill);
        if (idx === undefined || !skillVis[idx]) continue;
        const arr = stormsBySkill.get(idx);
        if (arr) arr.push(s);
        else stormsBySkill.set(idx, [s]);
        // one halo per storm — twin storms on one skill stay readable
        const sev = Math.min(1, Math.max(0, isFinite(s.severity) ? s.severity : 0));
        const sizeN = Math.max(0, isFinite(s.size) ? s.size : 0);
        const R = Math.min(2.5 + sizeN * 0.55, 8);
        const count = Math.min(150, Math.max(16, Math.round(16 + sizeN * 6)));
        const pts = new Float32Array(count * 3);
        for (let j = 0; j < count; j++) {
          const u = Math.random() * 2 - 1;
          const phi = Math.random() * Math.PI * 2;
          const s2 = Math.sqrt(1 - u * u);
          const r = R * (0.45 + 0.55 * Math.random());
          pts[j * 3] = Math.cos(phi) * s2 * r;
          pts[j * 3 + 1] = u * r * 0.5; // flattened — it reads as a cloud, not a ball
          pts[j * 3 + 2] = Math.sin(phi) * s2 * r;
        }
        const geo = new BufferGeometry();
        geo.setAttribute("position", new BufferAttribute(pts, 3));
        const baseOpacity = 0.25 + 0.45 * sev; // opacity ∝ severity, clamped 0.25–0.7
        const mat = new PointsMaterial({
          map: stormTex,
          color: STORM_HEX,
          size: 0.55,
          sizeAttenuation: true,
          transparent: true,
          opacity: baseOpacity,
          blending: AdditiveBlending,
          depthWrite: false,
        });
        const ptsObj = new Points<BufferGeometry, PointsMaterial>(geo, mat);
        const ha = hash01(s.id) * Math.PI * 2;
        ptsObj.position.set(Math.cos(ha) * 0.9, (hash01(s.id + "y") - 0.5) * 0.9, Math.sin(ha) * 0.9);
        skillVis[idx].group.add(ptsObj);
        halos.push({
          pts: ptsObj,
          mat,
          stormId: s.id,
          skillIdx: idx,
          baseOpacity,
          phase: hash01(s.id + "p") * Math.PI * 2,
          rotSpeed: 0.0025 + 0.004 * sev,
        });
      }
    }

    // ---- students: pooled instanced particles + traffic ----
    let capacity = 32;
    const studentMat = new MeshBasicMaterial({ color: 0xffffff }); // instanceColor does the talking
    let studentMesh = new InstancedMesh<SphereGeometry, MeshBasicMaterial>(
      studentGeo,
      studentMat,
      capacity
    );
    studentMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    studentMesh.frustumCulled = false;
    studentMesh.count = 0;
    scene.add(studentMesh);

    const connMat = new LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    let connPos = new BufferAttribute(new Float32Array(capacity * 6), 3);
    let connCol = new BufferAttribute(new Float32Array(capacity * 6), 3);
    connPos.setUsage(DynamicDrawUsage);
    connCol.setUsage(DynamicDrawUsage);
    const connGeo = new BufferGeometry();
    connGeo.setAttribute("position", connPos);
    connGeo.setAttribute("color", connCol);
    connGeo.setDrawRange(0, 0); // the pre-render paints an empty rig — no stray lines
    const connections = new LineSegments(connGeo, connMat);
    connections.frustumCulled = false;
    scene.add(connections);

    const liveMat = new PointsMaterial({
      map: ringTex,
      color: SIGNAL_HEX,
      size: 1.05,
      sizeAttenuation: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    let liveAttr = new BufferAttribute(new Float32Array(capacity * 3), 3);
    liveAttr.setUsage(DynamicDrawUsage);
    const liveGeo = new BufferGeometry();
    liveGeo.setAttribute("position", liveAttr);
    liveGeo.setDrawRange(0, 0); // no live rings until the first data sync
    const livePoints = new Points(liveGeo, liveMat);
    livePoints.frustumCulled = false;
    scene.add(livePoints);

    // one accent ring that follows the selected student, camera-facing
    const selRingMat = new SpriteMaterial({
      map: ringTex,
      color: ACCENT_HEX,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      opacity: 0.95,
    });
    const selRing = new Sprite(selRingMat);
    selRing.visible = false;
    scene.add(selRing);

    // link pulses: diagnosis in flight, max 24, recycled — built in the last build chunk
    let pulseAttr: BufferAttribute | null = null;
    let pulsePoints: Points<BufferGeometry, PointsMaterial> | null = null;
    let pulses: { u: number; idx: number }[] = [];
    let pulseCursor = 0;
    let spawnAcc = 0;
    function buildTraffic() {
      pulseAttr = new BufferAttribute(new Float32Array(PULSE_MAX * 3), 3);
      pulseAttr.setUsage(DynamicDrawUsage);
      const pulseGeo = new BufferGeometry();
      pulseGeo.setAttribute("position", pulseAttr);
      pulsePoints = new Points(
        pulseGeo,
        new PointsMaterial({
          map: glowTex,
          color: SIGNAL_HEX,
          size: 0.42,
          sizeAttenuation: true,
          transparent: true,
          blending: AdditiveBlending,
          depthWrite: false,
        })
      );
      pulsePoints.frustumCulled = false;
      scene.add(pulsePoints);
      pulses = Array.from({ length: PULSE_MAX }, () => ({ u: 1, idx: 0 }));
      for (let i = 0; i < PULSE_MAX; i++) pulseAttr.setXYZ(i, 0, -9999, 0);
    }

    function ensureCapacity(n: number) {
      if (n <= capacity) return;
      capacity = Math.min(MAX_STUDENTS, Math.max(32, Math.ceil(n * 1.4)));
      if (capacity < n) capacity = n;
      const prevMesh = studentMesh;
      studentMesh = new InstancedMesh<SphereGeometry, MeshBasicMaterial>(
        studentGeo,
        studentMat,
        capacity
      );
      studentMesh.instanceMatrix.setUsage(DynamicDrawUsage);
      studentMesh.frustumCulled = false;
      studentMesh.count = 0;
      scene.remove(prevMesh);
      scene.add(studentMesh);
      const prevConnGeo = connections.geometry;
      connPos = new BufferAttribute(new Float32Array(capacity * 6), 3);
      connCol = new BufferAttribute(new Float32Array(capacity * 6), 3);
      connPos.setUsage(DynamicDrawUsage);
      connCol.setUsage(DynamicDrawUsage);
      const connGeoNew = new BufferGeometry();
      connGeoNew.setAttribute("position", connPos);
      connGeoNew.setAttribute("color", connCol);
      connections.geometry = connGeoNew;
      prevConnGeo.dispose();
      const prevLiveGeo = livePoints.geometry;
      liveAttr = new BufferAttribute(new Float32Array(capacity * 3), 3);
      liveAttr.setUsage(DynamicDrawUsage);
      const liveGeoNew = new BufferGeometry();
      liveGeoNew.setAttribute("position", liveAttr);
      livePoints.geometry = liveGeoNew;
      prevLiveGeo.dispose();
      rebuildRayTargets();
    }

    // ---- particle physics (plain numbers — the hot loop stays allocation-free) ----
    type P = {
      id: string;
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      phase: number;
      offT: number; // tangential cloud offset
      offR: number; // radial cloud offset
      offY: number; // vertical cloud offset
      mastery: number[]; // per-skill, -1 = not observed
      weakest: number;
      strongest: number;
      weakM: number;
      strongM: number;
      mAvg: number;
      live: boolean;
    };
    const pool = new Map<string, P>(); // pooled by student id — join/leave live
    let particles: P[] = [];
    let lastStudents: MapStudent[] | null = null;
    let lastStorms: MapStorm[] | null = null;
    let stormsChanged = false;

    function syncStudents() {
      const list = dataRef.current.students;
      const skillCount = skillVis.length;
      const clamped = list.length > MAX_STUDENTS ? list.slice(0, MAX_STUDENTS) : list;
      const keep = new Set<string>();
      const next: P[] = [];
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
      ensureCapacity(particles.length);
      lastStudents = list;
      if (reducedMotion) settle(220);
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
          const nx = skillPosArr[dom * 3];
          const ny = skillPosArr[dom * 3 + 1];
          const nz = skillPosArr[dom * 3 + 2];
          const a = Math.atan2(nz, nx); // wrap the cloud around its node
          const tanX = -Math.sin(a);
          const tanZ = Math.cos(a);
          tx = nx + tanX * p.offT + Math.cos(a) * p.offR;
          ty = ny + p.offY;
          tz = nz + tanZ * p.offT + Math.sin(a) * p.offR;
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

    // ---- focus sets: rebuilt on change, never per frame ----
    let memberSet: Set<string> | null = null;
    let highlightSet: Set<string> | null = null;
    let lastSelStormId: string | null | undefined;
    let lastHighlightRef: string[] | undefined;

    function syncMembers() {
      memberSet = null;
      echoRing.parent?.remove(echoRing);
      echoRing.visible = false;
      const id = selectedStormRef.current;
      if (!id) return;
      const st = dataRef.current.storms.find((s) => s.id === id);
      if (!st) return;
      const idx = skillIdxById.get(st.skill);
      if (idx !== undefined && skillVis[idx]) {
        skillVis[idx].group.add(echoRing);
        echoRing.visible = true;
      }
      if (st.students && st.students.length > 0) memberSet = new Set(st.students.map((m) => m.studentId));
    }

    // ---- scratch objects — the hot loop allocates nothing ----
    const _m = new Matrix4();
    const _p = new Vector3();
    const _s = new Vector3();
    const _q = new Quaternion();
    const _c = new Color();
    const _white = new Color(0xffffff);
    const _green = new Color(OK_HEX);

    let hoverStudentId: string | null = null;
    let hoverSkillIdx = -1;

    function writeInstances() {
      const selId = selectedStudentRef.current;
      const focus = highlightSet ?? memberSet; // explicit highlight overrides storm members
      const wave2 = dataRef.current.wave >= 2;
      const pos = connPos.array as Float32Array;
      const col = connCol.array as Float32Array;
      const n = particles.length;
      for (let i = 0; i < n; i++) {
        const p = particles[i];
        let scale = 1;
        let dim = 1;
        let boost = 0;
        if (focus) {
          if (focus.has(p.id)) {
            scale = 1.3;
            boost = 0.18;
          } else {
            scale = 0.85;
            dim = 0.6; // others dim to 60%
          }
        }
        if (hoverStudentId === p.id) scale = Math.max(scale, 1.25);
        if (selId === p.id) scale = 1.6;
        _p.set(p.x, p.y, p.z);
        _s.setScalar(scale);
        _m.compose(_p, _q, _s);
        studentMesh.setMatrixAt(i, _m);
        _c.setHex(masteryHex(p.mAvg));
        if (dim < 1) _c.multiplyScalar(dim);
        if (boost > 0) _c.lerp(_white, boost);
        studentMesh.setColorAt(i, _c);

        // the drift link: particle → the skill it is being pulled toward
        const dom = wave2 ? p.strongest : p.weakest;
        const o = i * 6;
        pos[o] = p.x;
        pos[o + 1] = p.y;
        pos[o + 2] = p.z;
        if (dom >= 0) {
          pos[o + 3] = skillPosArr[dom * 3];
          pos[o + 4] = skillPosArr[dom * 3 + 1];
          pos[o + 5] = skillPosArr[dom * 3 + 2];
        } else {
          pos[o + 3] = p.x;
          pos[o + 4] = p.y;
          pos[o + 5] = p.z;
        }
        const lit = (focus !== null && focus.has(p.id)) || selId === p.id || hoverStudentId === p.id;
        const r = lit ? SIGNAL_RGB[0] * 0.35 : ACCENT_RGB[0] * 0.08;
        const g = lit ? SIGNAL_RGB[1] * 0.35 : ACCENT_RGB[1] * 0.08;
        const b = lit ? SIGNAL_RGB[2] * 0.35 : ACCENT_RGB[2] * 0.08;
        col[o] = r;
        col[o + 1] = g;
        col[o + 2] = b;
        col[o + 3] = r;
        col[o + 4] = g;
        col[o + 5] = b;
      }
      studentMesh.count = n;
      studentMesh.instanceMatrix.needsUpdate = true;
      if (studentMesh.instanceColor) studentMesh.instanceColor.needsUpdate = true;
      connections.geometry.setDrawRange(0, n * 2);
      connPos.needsUpdate = true;
      connCol.needsUpdate = true;

      // live students carry their pulsing signal ring
      const lp = liveAttr.array as Float32Array;
      let li = 0;
      for (let i = 0; i < n; i++) {
        const p = particles[i];
        if (!p.live) continue;
        lp[li * 3] = p.x;
        lp[li * 3 + 1] = p.y;
        lp[li * 3 + 2] = p.z;
        li++;
      }
      livePoints.geometry.setDrawRange(0, li);
      liveAttr.needsUpdate = true;
      // live signal ring keeps pulsing under reduced motion — it's a status indicator
      liveMat.size = reducedMotion ? 1.05 + 0.07 * Math.sin(simT * 1.6) : 1.05 + 0.18 * Math.sin(simT * 4.4);
    }

    function updateSkills() {
      const green = greenPulse > 0 ? Math.sin(greenPulse * Math.PI) : 0;
      for (let i = 0; i < skillVis.length; i++) {
        const sv = skillVis[i];
        sv.group.position.y = sv.baseY + (reducedMotion ? 0 : Math.sin(simT * 0.6 + i * 1.7) * 0.3);
        skillPosArr[i * 3] = sv.group.position.x;
        skillPosArr[i * 3 + 1] = sv.group.position.y;
        skillPosArr[i * 3 + 2] = sv.group.position.z;
        sv.shell.rotation.y += 0.004 * (reducedMotion ? 0.35 : 1); // the cage slowly precesses
        sv.shell.rotation.x = Math.sin(simT * 0.35 + i * 1.3) * 0.16;
        const hoveredThis = hoverSkillIdx === i;
        sv.core.scale.setScalar(
          1 + (hoveredThis ? 0.18 : 0.04) + 0.45 * green + (reducedMotion ? 0 : 0.05 * Math.sin(simT * 2 + i))
        );
        _c.setHex(sv.avg >= 0 ? masteryHex(sv.avg) : NO_DATA_HEX);
        if (green > 0) _c.lerp(_green, green);
        sv.coreMat.color.copy(_c);
        sv.glowMat.color.copy(_c);
        // the slim light beam: node → floor, breathing softly
        const gy = sv.group.position.y;
        sv.beam.position.set(sv.group.position.x, (gy + FLOOR_Y) / 2, sv.group.position.z);
        sv.beam.scale.set(1, Math.max(0.1, gy - FLOOR_Y), 1);
        sv.beamMat.opacity = reducedMotion ? 0.3 : 0.24 + 0.1 * Math.sin(simT * 1.4 + i);
      }
      for (const h of halos) {
        h.pts.rotation.y += h.rotSpeed * (reducedMotion ? 0.35 : 1); // slow swirl (calm under reduced motion)
        h.pts.scale.setScalar(1 + 0.06 * Math.sin(simT * 0.9 + h.phase)); // pulsing scale
        h.mat.opacity = Math.min(0.8, h.baseOpacity * (h.stormId === selectedStormRef.current ? 1.35 : 1));
      }
      if (echoRing.visible) {
        const s = 4.6 + Math.sin(simT * 2.2) * 0.35;
        echoRing.scale.set(s, s, 1);
        echoRingMat.opacity = 0.55 + 0.25 * Math.sin(simT * 2.2);
      }
    }

    function updatePulses(dt: number) {
      const pa = pulseAttr;
      if (!pa) return; // the traffic chunk hasn't landed yet — nothing in flight
      const n = particles.length;
      if (n > 0) {
        spawnAcc += dt;
        const spawnRate = reducedMotion ? 0.3 : 0.11; // traffic slows but never stalls under reduced motion
        while (spawnAcc >= spawnRate) {
          spawnAcc -= spawnRate;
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
      }
      const wave2 = dataRef.current.wave >= 2;
      for (let i = 0; i < PULSE_MAX; i++) {
        const pl = pulses[i];
        if (pl.u < 1 && pl.idx < n) {
          pl.u += dt * 0.8;
          const p = particles[pl.idx];
          const dom = wave2 ? p.strongest : p.weakest;
          if (dom < 0 || pl.u >= 1) {
            pl.u = 1;
            pa.setXYZ(i, 0, -9999, 0);
          } else {
            const e = pl.u * pl.u * (3 - 2 * pl.u); // smoothstep — sparks ease out on arrival
            pa.setXYZ(
              i,
              p.x + (skillPosArr[dom * 3] - p.x) * e,
              p.y + (skillPosArr[dom * 3 + 1] - p.y) * e,
              p.z + (skillPosArr[dom * 3 + 2] - p.z) * e
            );
          }
        } else {
          pl.u = 1;
          pa.setXYZ(i, 0, -9999, 0);
        }
      }
      pa.needsUpdate = true;
    }

    function updateSelRing() {
      const selId = selectedStudentRef.current;
      const p = selId ? pool.get(selId) : undefined;
      if (p && particles.indexOf(p) >= 0) {
        selRing.visible = true;
        selRing.position.set(p.x, p.y, p.z);
        const s = 1.45 + Math.sin(simT * 3) * 0.08;
        selRing.scale.set(s, s, 1);
      } else {
        selRing.visible = false;
      }
    }

    // ---- the frame budget: one data-diff + physics pass, no allocations ----

    let lostSince = 0;

    // the quality ladder — each tier sheds load the read never depended on
    function applyQuality(t: number) {
      if (t >= 1) {
        // far-field decoration goes first: the nebulae + the star shell
        if (nebulae) nebulae.visible = false;
        if (starsPts) starsPts.visible = false;
      }
      if (t >= 2) {
        // then the beams, the sweep, and the traffic — plus a 1x pixel ratio
        for (const sv of skillVis) sv.beam.visible = false;
        connections.visible = false;
        if (pulsePoints) pulsePoints.visible = false;
        resize();
      }
    }

    function tick(now: number) {
      if (glDeadRef.current) return; // fallback mounted — stop feeding a dead GL
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      // reduced motion runs calm, not frozen: ambient time flows at ~1/3 speed
      simT += dt * (reducedMotion ? 0.35 : 1);
      const data = dataRef.current;

      // frame telemetry → the quality ladder (waits out warmup, then sheds a tier
      // whenever the smoothed frame cost stays above ~27ms ≈ under 37fps)
      emaDt = emaDt * 0.9 + Math.min(dt * 1000, 50) * 0.1;
      if (now > warmupUntil && now > tierLockUntil && quality < 3 && emaDt > 27) {
        quality++;
        tierLockUntil = now + 2500;
        if (quality >= 3) {
          // nothing left to shed — the 2d engine draws this scene faster than a dying gl
          applyPerfDeck();
          glDeadRef.current = true;
          setGlDead(true);
          return;
        }
        applyQuality(quality);
      }
      if (now - badgeAt > 500) {
        badgeAt = now;
        badgeEl ??= document.getElementById("map-engine-badge");
        if (badgeEl) {
          const fps = Math.round(1000 / Math.max(1, emaDt));
          badgeEl.textContent =
            quality > 0 ? `ENGINE · WEBGL 3D · Q${quality} · ${fps} FPS` : `ENGINE · WEBGL 3D · ${fps} FPS`;
        }
      }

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

      // wave 2: the healing migration — spring surge, then a green landing pulse
      let waveFlipped = false;
      if (data.wave !== lastWave) {
        waveFlipped = true;
        const entering2 = data.wave >= 2 && lastWave < 2;
        lastWave = data.wave;
        boostFrames = entering2 ? MIGRATE_FRAMES : 0;
      }
      if (boostFrames > 0) {
        boostFrames--;
        if (boostFrames === 0) greenPulse = 1; // the wave has landed
      }
      if (greenPulse > 0) greenPulse = Math.max(0, greenPulse - dt / 0.9);

      // focus sets rebuild only on change
      if (selectedStormRef.current !== lastSelStormId || stormsChanged) {
        lastSelStormId = selectedStormRef.current;
        syncMembers();
      }
      if (highlightRef.current !== lastHighlightRef) {
        lastHighlightRef = highlightRef.current;
        highlightSet = highlightRef.current && highlightRef.current.length > 0 ? new Set(highlightRef.current) : null;
      }
      stormsChanged = false;

      // context loss: give the driver 4s to restore, then degrade to 2D
      const gl = engine.getContext();
      if (gl.isContextLost()) {
        if (!lostSince) lostSince = now;
        else if (now - lostSince > 4000) {
          glDeadRef.current = true;
          setGlDead(true);
          return;
        }
      } else {
        lostSince = 0;
      }

      if (reducedMotion && waveFlipped) settle(220);
      updateSkills();
      stepPhysics(); // students repositioning is data, not decoration — always runs
      writeInstances();
      updatePulses(dt);
      updateSelRing();
      pickFrame();

      if (sweep) {
        // the scanning radar is a status signal — keep it alive (until tier 2 sheds it)
        sweep.visible = quality < 2 && !!data.scanning;
        if (sweep.visible) sweep.rotation.y = -simT * (reducedMotion ? 0.75 : 1.5);
      }
      if (starMat) starMat.uniforms.uTime.value = simT;

      controls.update();
      engine.render(scene, camera);
    }

    // ---- pointer: raycast hover + drag-aware clicks ----
    const raycaster = new Raycaster();
    const ndc = new Vector2();
    const hits: Intersection[] = [];
    let hoverStudentIdx = -1;
    let isDown = false;
    let dragged = false;
    let downX = 0;
    let downY = 0;

    function pick(clientX: number, clientY: number) {
      hoverStudentIdx = -1;
      hoverSkillIdx = -1;
      hoverStudentId = null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      hits.length = 0;
      raycaster.intersectObjects(rayTargets, false, hits);
      if (hits.length === 0) return;
      const h = hits[0];
      if (h.object === studentMesh) {
        if (typeof h.instanceId === "number" && h.instanceId < particles.length) {
          hoverStudentIdx = h.instanceId;
          hoverStudentId = particles[hoverStudentIdx].id;
        }
      } else {
        const idx = h.object.userData.skillIdx;
        if (typeof idx === "number") hoverSkillIdx = idx;
      }
    }

    // pointer events only mark the latest position — the raycast + tooltip ride
    // the frame loop, so a fast drag costs one pick per frame, not one per event
    let pendingX = 0;
    let pendingY = 0;
    let pointerDirty = false;
    function onPointerMove(e: PointerEvent) {
      if (isDown && Math.hypot(e.clientX - downX, e.clientY - downY) > 6) dragged = true;
      pendingX = e.clientX;
      pendingY = e.clientY;
      pointerDirty = true;
    }
    function pickFrame() {
      if (!pointerDirty) return;
      pointerDirty = false;
      pick(pendingX, pendingY);
      canvas.style.cursor = hoverStudentIdx >= 0 || hoverSkillIdx >= 0 ? "pointer" : "default";
      const rect = canvas.getBoundingClientRect();
      const mx = pendingX - rect.left;
      const my = pendingY - rect.top;
      if (hoverStudentIdx >= 0 && hoverStudentId) {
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
        setHovered(null);
      }
    }

    function onPointerDown(e: PointerEvent) {
      isDown = true;
      dragged = false;
      downX = e.clientX;
      downY = e.clientY;
    }

    function onPointerUp() {
      isDown = false;
    }

    function onPointerLeave() {
      hoverStudentIdx = -1;
      hoverSkillIdx = -1;
      hoverStudentId = null;
      isDown = false;
      dragged = false;
      setHovered(null);
      canvas.style.cursor = "default";
    }

    function onClick() {
      if (dragged) return; // an orbit drag is not a click
      if (hoverStudentIdx >= 0 && hoverStudentId) {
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

    // pointermove is the hot path — passive so the browser skips scroll-block
    // bookkeeping (these handlers never call preventDefault)
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointerleave", onPointerLeave);
    canvas.addEventListener("click", onClick);

    // auto-rotate yields to the teacher, resumes 3s after they let go
    let resumeTimer: ReturnType<typeof setTimeout> | null = null;
    controls.addEventListener("start", () => {
      controls.autoRotate = false;
      if (resumeTimer) {
        clearTimeout(resumeTimer);
        resumeTimer = null;
      }
    });
    controls.addEventListener("end", () => {
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        if (running && !reducedMotion) controls.autoRotate = true;
        resumeTimer = null;
      }, 3000);
    });

    // ---- sizing, visibility, and the single RAF loop ----
    function resize() {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      engine.setPixelRatio(quality >= 2 ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
      engine.setSize(w, h, false);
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
      const build = buildQueue.shift();
      if (build) {
        build(); // one staged chunk per frame; the full tick takes over after
        lastNow = now;
        controls.update();
        engine.render(scene, camera);
      } else {
        tick(now);
      }
      raf = requestAnimationFrame(frame);
    }

    // ---- staged wake-up: chunk 1 (floor + skill cores + empty pools) painted
    // synchronously above; the rest of the scene drains from this queue one
    // chunk per frame inside the single RAF loop, then the loop just ticks ----
    const buildQueue: (() => void)[] = [
      buildSky, // chunk 2: star shell, nebulae, radar sweep
      () => {
        // chunk 3: students + storms migrate in (springs settle if reduced)
        syncStudents();
        syncStorms();
        syncSkillVisuals();
      },
      () => {
        // chunk 4: traffic pulses + the pricey node label canvases
        buildTraffic();
        attachSkillLabels();
        for (const sv of skillVis) {
          if (sv.labelCtx && sv.labelTex) {
            drawSkillLabel(sv.labelCtx, sv.label, sv.avgPct === -999 ? -1 : sv.avgPct);
            sv.labelTex.needsUpdate = true;
          }
        }
      },
    ];
    buildSkills(); // chunk 1: floor + skill cores (labels deferred)
    builtSkillsKey = skillsKeyRef.current;
    if (reducedMotion) canvas.style.transition = "none";
    controls.update();
    engine.render(scene, camera); // warm the pipeline before the reveal
    canvas.style.opacity = "1"; // fade the canvas in — never a black flash
    wake(); // the single loop starts: one build chunk per frame, then ticking

    // ---- teardown: walk the scene, free every GPU resource ----
    return () => {
      running = false;
      if (raf !== 0) cancelAnimationFrame(raf);
      raf = 0;
      if (resumeTimer) clearTimeout(resumeTimer);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("click", onClick);
      controls.dispose();
      scene.traverse((obj) => {
        if (obj instanceof Mesh || obj instanceof Points || obj instanceof Line) {
          obj.geometry.dispose();
        }
        const mat = (obj as Mesh).material as Material | Material[] | undefined;
        if (mat) {
          const list = Array.isArray(mat) ? mat : [mat];
          for (const m of list) {
            const mm = m as Material & { map?: Texture | null };
            if (mm.map) mm.map.dispose();
            m.dispose();
          }
        }
      });
      if (!echoRing.parent) echoRingMat.dispose(); // never attached → traverse can't see it
      engine.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- tooltip content derives from props so it stays fresh as the snapshot moves ----
  const liveCount = students.reduce((a, s) => a + (s.live ? 1 : 0), 0);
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

  // no WebGL (or it died mid-session) — the 2D map takes over, same interaction contract
  if (glDead) {
    return (
      <div className="relative w-full h-full">
        <KnowledgeMap
          students={students}
          storms={storms}
          wave={wave}
          skills={skills}
          scanning={scanning}
          onSelectStorm={onSelectStorm}
          onSelectStudent={onSelectStudent}
          selectedStormId={selectedStormId}
          selectedStudentId={selectedStudentId}
          highlightStudentIds={highlightStudentIds}
        />
        <div className="pointer-events-none absolute bottom-2 right-2.5 z-10">
          <span className="mono rounded border border-subline bg-panel/80 px-2 py-1 text-[10px] tracking-[0.14em] text-dim">
            ENGINE · CANVAS 2D
          </span>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative w-full h-full">
      <canvas
        ref={canvasRef}
        className="absolute inset-0"
        style={{ opacity: 0, transition: "opacity 700ms cubic-bezier(.16,1,.3,1)" }}
        role="img"
        aria-label={`3D knowledge map: ${students.length} students across ${skillList.length} skills, ${storms.length} active storms. Student particles are pulled toward the skills they have not mastered; misconception clouds ring the skills they poison.`}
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
          {students.length} STUDENTS · {storms.length} STORMS
          {liveCount > 0 ? ` · ${liveCount} LIVE` : ""}
          {wave >= 2 ? " · WAVE 2" : ""}
        </p>
      </div>
      <div className="pointer-events-none absolute bottom-2 right-2.5 z-10">
        <span
          id="map-engine-badge"
          className="mono rounded border border-subline bg-panel/80 px-2 py-1 text-[10px] tracking-[0.14em] text-dim"
        >
          ENGINE · WEBGL 3D
        </span>
      </div>
    </div>
  );
}
