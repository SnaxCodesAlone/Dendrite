/**
 * augment — read orchestration. Storm reads are cache-first (the cache lives
 * only in this tab's memory and keys off the storm's shape, so a changed
 * storm invalidates itself); the class summary is always fresh because it
 * ships once per export. AugmentErrors pass straight through to the UI.
 */
import { augmentComplete } from "./call";
import { classSummaryPrompt, stormReadPrompt } from "./prompts";
import type { Snap, SnapPlan, SnapStorm } from "@/lib/types/console";

export interface StormRead {
  provider: string;
  model: string;
  text: string;
}

/**
 * the cache signature — the read stays valid while the storm's shape holds:
 * same students caught, same severity, same confidence.
 */
export function stormReadSig(storm: SnapStorm): string {
  return `${storm.students.length}:${storm.severity}:${storm.confidence}`;
}

/** stormId → the read + the sig it was minted under */
const cache = new Map<string, { sig: string; read: StormRead }>();

export function cacheStormRead(stormId: string, sig: string, read: StormRead): void {
  cache.set(stormId, { sig, read });
}

/** the cached read only counts while the sig still matches — else null */
export function getCachedStormRead(stormId: string, sig: string): StormRead | null {
  const hit = cache.get(stormId);
  return hit && hit.sig === sig ? hit.read : null;
}

/** every cached read, keyed by storm id — for the pdf exporter */
export function allStormReads(): Record<string, StormRead> {
  const out: Record<string, StormRead> = {};
  for (const [stormId, entry] of cache) out[stormId] = entry.read;
  return out;
}

/** the storm deep-dive — cache-first, one wire call on a miss */
export async function augmentStormRead(
  storm: SnapStorm,
  plan: SnapPlan | null,
  snap: Snap
): Promise<StormRead> {
  const sig = stormReadSig(storm);
  const cached = getCachedStormRead(storm.id, sig);
  if (cached) return cached;
  const res = await augmentComplete(stormReadPrompt(storm, plan, snap));
  const read: StormRead = { provider: res.provider, model: res.model, text: res.text };
  cacheStormRead(storm.id, sig, read);
  return read;
}

/** the class executive read — always fresh, never cached (it ships per export) */
export async function augmentClassSummary(snap: Snap): Promise<StormRead> {
  const res = await augmentComplete(classSummaryPrompt(snap));
  return { provider: res.provider, model: res.model, text: res.text };
}
