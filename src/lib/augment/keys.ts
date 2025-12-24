/**
 * augment — the byo-key layer's config store. The teacher's own Gemini or
 * OpenAI key lives ONLY in this browser's localStorage; the deterministic
 * engine never reads it and the app works 100% without it. Everything here
 * is SSR-safe: window is touched inside functions, never at module scope.
 */

export type AugmentProvider = "gemini" | "openai";

export interface AugmentConfig {
  provider: AugmentProvider;
  apiKey: string;
  model?: string;
}

/** localStorage slot + the custom event fired on every save/clear */
const STORAGE_KEY = "dendrite.augment.v1";
const CHANGE_EVENT = "augment:change";

function isProvider(v: unknown): v is AugmentProvider {
  return v === "gemini" || v === "openai";
}

/** the browser store — null on the server or when storage is locked down */
function store(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null; // some privacy modes throw on access
  }
}

/** fire the change event so live UI flips without a reload */
function notifyChange(): void {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
  try {
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // event bus unavailable — subscribers re-read on their next render
  }
}

/** read the stored config — null when nothing (or nothing valid) is stored */
export function getAugmentConfig(): AugmentConfig | null {
  const s = store();
  if (!s) return null;
  let raw: string | null;
  try {
    raw = s.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { provider?: unknown; apiKey?: unknown; model?: unknown };
    if (!isProvider(parsed.provider)) return null;
    if (typeof parsed.apiKey !== "string" || !parsed.apiKey.trim()) return null;
    const model =
      typeof parsed.model === "string" && parsed.model.trim() ? parsed.model.trim() : undefined;
    return { provider: parsed.provider, apiKey: parsed.apiKey, model };
  } catch {
    return null; // corrupt payload — treat as unconfigured, never throw
  }
}

/** write the config (sanitized: trimmed, empty model dropped) and notify */
export function saveAugmentConfig(cfg: AugmentConfig): void {
  const s = store();
  if (!s || !isProvider(cfg?.provider)) return;
  const clean: AugmentConfig = {
    provider: cfg.provider,
    apiKey: cfg.apiKey.trim(),
    model: cfg.model?.trim() ? cfg.model.trim() : undefined,
  };
  if (!clean.apiKey) return;
  try {
    s.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    return; // storage full/blocked — the app just stays deterministic
  }
  notifyChange();
}

/** drop the key entirely and notify */
export function clearAugmentConfig(): void {
  const s = store();
  if (!s) return;
  try {
    s.removeItem(STORAGE_KEY);
  } catch {
    // nothing stored, nothing to clear
  }
  notifyChange();
}

/**
 * soft format hints only — a mismatch is a gentle warning, never a block:
 * gemini keys start "AIza" (>=30 chars), openai keys start "sk-" (>=40).
 */
export function looksLikeKey(provider: AugmentProvider, key: string): boolean {
  const k = key.trim();
  if (provider === "gemini") return k.startsWith("AIza") && k.length >= 30;
  return k.startsWith("sk-") && k.length >= 40;
}

/**
 * subscribe to config changes — own-tab saves/clears arrive via the custom
 * "augment:change" event, other tabs via the native storage event. returns
 * an unlisten. a no-op unlisten on the server.
 */
export function onAugmentChange(cb: () => void): () => void {
  if (typeof window === "undefined" || typeof window.addEventListener !== "function") {
    return () => {};
  }
  const onStorage = (e: Event) => {
    // storage fires in OTHER tabs only; key === null means localStorage.clear()
    const key = (e as StorageEvent).key;
    if (key === null || key === STORAGE_KEY) cb();
  };
  window.addEventListener(CHANGE_EVENT, cb as EventListener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb as EventListener);
    window.removeEventListener("storage", onStorage);
  };
}
