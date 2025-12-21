/**
 * Console shared types — one payload shape for every mission-console panel.
 * The snapshot comes from the store (server); these are the client mirrors.
 */

export interface SnapStudent {
  id: string;
  name: string;
  live: boolean;
  items: number;
  correct: number;
  mastery: Record<string, number>;
  misconceptions: Record<string, number>;
  undetected: number;
  scannedAt: number;
}

export interface SnapStormStudent {
  studentId: string;
  name: string;
  quote: string;
}

export interface SnapStorm {
  id: string;
  skill: string;
  misconceptionId: string;
  misconceptionName: string;
  students: SnapStormStudent[];
  size: number;
  severity: number;
  confidence: number;
  evidenceQuote: string;
}

export interface SnapPlan {
  stormId: string;
  skill: string;
  misconceptionId: string;
  headline: string;
  strategy: string;
  citation?: string;
  stations: { station: string; title: string; minutes: number; grouping: string; steps: string[] }[];
  students: string[];
}

export interface SnapReview {
  studentName: string;
  skill: string;
  dueInDays: number;
  stability: number;
  difficulty: number;
}

export interface SnapHerald {
  studentName: string;
  channel: string;
  text: string;
  gradeLevel: number;
  passed: boolean;
  engine: string;
}

export interface SnapEvent {
  seq: number;
  ts: number;
  agent: string;
  level: "info" | "ok" | "warn" | "error";
  engine: "sys" | "det";
  ms: number;
  message: string;
}

export interface SnapMetrics {
  students: number;
  itemsScored: number;
  accuracy: number;
  diagnosedMisconceptions: number;
  uninterpretable: number;
  storms: number;
  plans: number;
  reviewsScheduled: number;
  detEvents: number;
  detRatio: number;
  avgPipelineMs: number;
  skillMastery: Record<string, number | null>;
}

export interface Snap {
  code: string;
  className: string;
  topic: string;
  isDemo: boolean;
  createdAt: number;
  status: "live" | "complete";
  replaying: boolean;
  /** CORE-ONLY MODE: true = the class-level diagnostic layer is suppressed
   * (no storms, no intervention plans) and the room streams raw scores. */
  ablated: boolean;
  wave: number;
  totalExpected: number | null;
  seats: number;
  liveCount: number;
  kit: {
    id: string;
    name: string;
    isCustom: boolean;
    itemCount: number;
    minutes: number;
    skills: { id: string; name: string; short: string }[];
    /** kit-scoped misconception citations (teacher-labeled distractors) */
    mcCitations?: Record<string, string>;
  };
  students: SnapStudent[];
  storms: SnapStorm[];
  plans: SnapPlan[];
  reviews: SnapReview[];
  heralds: SnapHerald[];
  narratives: Record<string, string>;
  tips: Record<string, string>;
  events: SnapEvent[];
  metrics: SnapMetrics;
}

export interface RoomCard {
  code: string;
  className: string;
  topic: string;
  isDemo: boolean;
  createdAt: number;
  status: "streaming" | "live" | "complete";
  wave: number;
  students: number;
  liveStudents: number;
  storms: number;
  seats: number;
  kit: {
    id: string;
    name: string;
    isCustom: boolean;
    itemCount: number;
    minutes: number;
  };
}
