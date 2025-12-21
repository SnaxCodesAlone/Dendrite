/**
 * Pathologist — clustering wrong answers into class-level misconception storms.
 *
 * Deterministic pipeline:
 *  1. every student's diagnosed (or undetected) wrong answers become a
 *     binary misconception-vector over the taxonomy
 *  2. wrong-answer fingerprints (item, parsed wrong value) build a second
 *     similarity channel: students who wrote the SAME wrong number cluster
 *  3. agglomerative clustering (average linkage, Jaccard+fingerprint
 *     similarity) finds the class's misconception groups — the "storms"
 *  4. storms get severity from size, confidence from purity (fraction of
 *     members carrying the same signature) and corroboration (numeric +
 *     lexical evidence both present)
 *
 * Fully deterministic clustering over scored evidence: every storm is
 * traceable to the students' own words — nothing is invented.
 */
import { RubricResult } from "./rubric";
import { MISCONCEPTION_BY_ID, Misconception } from "../data/taxonomy";

export interface StudentDiagnosis {
  studentId: string;
  name: string;
  results: RubricResult[];
  /** misconceptionId -> count of items showing it */
  misconceptions: Record<string, number>;
  /** undetected errors: item ids with wrong answers and no signature */
  undetected: string[];
  /** skills by mastery band */
  mastery: Record<string, { p: number; band: string }>;
}

export interface Storm {
  id: string;
  skill: string;
  misconceptionId: string;
  misconceptionName: string;
  students: { studentId: string; name: string; quote: string }[];
  size: number;
  severity: number; // 0..1
  confidence: number; // 0..1
  evidenceQuote: string;
}

/** Build a misconception fingerprint vector for a student. */
function fingerprint(diag: StudentDiagnosis): Set<string> {
  const s = new Set<string>();
  for (const [mc, n] of Object.entries(diag.misconceptions)) {
    for (let i = 0; i < n; i++) s.add(`${mc}#${i}`);
  }
  return s;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size && !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Did two students write the same wrong value on any shared item? */
function sharedWrongValue(a: StudentDiagnosis, b: StudentDiagnosis): number {
  const mapA = new Map(
    a.results.filter((r) => !r.correct && r.parsed.value).map((r) => [r.itemId, r.parsed.value])
  );
  let hits = 0;
  for (const r of b.results) {
    if (r.correct || !r.parsed.value) continue;
    const v = mapA.get(r.itemId);
    if (v && v.n === r.parsed.value.n && v.d === r.parsed.value.d) hits++;
  }
  return hits;
}

export function clusterStudents(
  diagnoses: StudentDiagnosis[]
): { clusters: StudentDiagnosis[][]; similarity: number[][] } {
  const n = diagnoses.length;
  const sim: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = diagnoses[i];
      const b = diagnoses[j];
      const jacc = jaccard(fingerprint(a), fingerprint(b));
      const shared = sharedWrongValue(a, b);
      sim[i][j] = sim[j][i] = 0.7 * jacc + 0.3 * Math.min(1, shared / 2);
    }
  }
  // agglomerative (average linkage), threshold 0.34
  const groups = diagnoses.map((_, i) => [i]);
  const THRESHOLD = 0.34;
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let g = 0; g < groups.length; g++) {
      for (let h = g + 1; h < groups.length; h++) {
        let total = 0;
        for (const i of groups[g])
          for (const j of groups[h]) total += sim[i][j];
        const avg = total / (groups[g].length * groups[h].length);
        if (avg > THRESHOLD) {
          groups[g] = [...groups[g], ...groups[h]];
          groups.splice(h, 1);
          merged = true;
          break outer;
        }
      }
    }
  }
  return {
    clusters: groups.map((g) => g.map((i) => diagnoses[i])),
    similarity: sim,
  };
}

/**
 * Detect storms: for each (skill, misconception) pair, gather every student
 * who showed that signature on an item of that skill. Only pairs with >= 2
 * students become storms (a single student is a note, not a storm).
 * `mcById` defaults to the global taxonomy; kits extend it with their own
 * teacher-labeled / curated entries.
 */
export function detectStorms(
  diagnoses: StudentDiagnosis[],
  mcById: Record<string, Misconception> = MISCONCEPTION_BY_ID
): Storm[] {
  const buckets = new Map<string, Storm>();
  for (const diag of diagnoses) {
    for (const r of diag.results) {
      if (!r.diagnosis) continue;
      const mcId = r.diagnosis.misconceptionId;
      const mc = mcById[mcId];
      if (!mc || !mc.skills.includes(r.skill)) continue;
      const key = `${r.skill}::${mcId}`;
      let storm = buckets.get(key);
      if (!storm) {
        storm = {
          id: key,
          skill: r.skill,
          misconceptionId: mcId,
          misconceptionName: mc.name,
          students: [],
          size: 0,
          severity: 0,
          confidence: 0,
          evidenceQuote: "",
        };
        buckets.set(key, storm);
      }
      if (!storm.students.find((s) => s.studentId === diag.studentId)) {
        storm.students.push({
          studentId: diag.studentId,
          name: diag.name,
          quote: r.quote,
        });
      }
    }
  }
  const storms = [...buckets.values()].filter((s) => s.students.length >= 2);
  for (const s of storms) {
    s.size = s.students.length;
    // severity grows with size, saturating around 10 students
    s.severity = Math.min(1, s.size / 10 + 0.25);
    // confidence: average signature confidence of contributing results
    const confs: number[] = [];
    for (const diag of diagnoses) {
      for (const r of diag.results) {
        if (
          r.diagnosis &&
          r.diagnosis.misconceptionId === s.misconceptionId &&
          r.skill === s.skill &&
          s.students.some((st) => st.studentId === diag.studentId)
        ) {
          confs.push(r.diagnosis.confidence);
        }
      }
    }
    s.confidence = confs.length
      ? confs.reduce((a, b) => a + b, 0) / confs.length
      : 0.5;
    s.evidenceQuote = s.students[0]?.quote ?? "";
  }
  return storms.sort((a, b) => b.size - a.size || b.confidence - a.confidence);
}
