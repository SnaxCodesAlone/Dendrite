"use client";

/**
 * AUGMENT — the optional ai layer's settings drawer. A teacher pastes their
 * own Gemini or OpenAI key; it stays in this browser's localStorage and
 * calls go browser → provider directly. Nothing about the deterministic
 * engine depends on any of it — this drawer only unlocks two optional AI
 * reads. Violet is the layer's accent, deliberately distinct from the cyan
 * of the deterministic HUD.
 */
import { useEffect, useRef, useState } from "react";
import {
  clearAugmentConfig,
  getAugmentConfig,
  looksLikeKey,
  onAugmentChange,
  saveAugmentConfig,
  type AugmentConfig,
  type AugmentProvider,
} from "@/lib/augment/keys";
import { AugmentError, augmentComplete, type AugmentErrorKind } from "@/lib/augment/call";

/** provider defaults — shown as the model field's placeholder */
const DEFAULT_MODEL: Record<AugmentProvider, string> = {
  gemini: "gemini-2.0-flash",
  openai: "gpt-4o-mini",
};

const PROVIDERS: { id: AugmentProvider; label: string; url: string; urlLabel: string }[] = [
  {
    id: "gemini",
    label: "gemini",
    url: "https://aistudio.google.com/apikey",
    urlLabel: "get a gemini key → https://aistudio.google.com/apikey",
  },
  {
    id: "openai",
    label: "openai",
    url: "https://platform.openai.com/api-keys",
    urlLabel: "get an openai key → https://platform.openai.com/api-keys",
  },
];

type TestState =
  | { phase: "idle" }
  | { phase: "testing" }
  | { phase: "online"; text: string }
  | { phase: "error"; message: string; kind: AugmentErrorKind };

/** the key field's show/hide eye — filled when the key is visible */
function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path
        d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z"
        fill={off ? "none" : "currentColor"}
        fillOpacity={off ? 0 : 0.18}
      />
      <circle cx="12" cy="12" r="2.6" fill={off ? "none" : "currentColor"} />
      {off && <path d="M4 4l16 16" />}
    </svg>
  );
}

export default function AugmentPanel({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  // the parent re-renders per SSE tick — keep the latest close handler in a ref
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const [provider, setProvider] = useState<AugmentProvider>("gemini");
  const [keyInput, setKeyInput] = useState("");
  const [modelInput, setModelInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [test, setTest] = useState<TestState>({ phase: "idle" });
  /** the live saved config — flips the moment a save/clear lands anywhere */
  const [cfg, setCfg] = useState<AugmentConfig | null>(null);

  // live state: own-tab changes via the custom event, other tabs via storage
  useEffect(() => {
    setCfg(getAugmentConfig());
    return onAugmentChange(() => setCfg(getAugmentConfig()));
  }, []);

  // opening the drawer seeds the form from what's stored
  useEffect(() => {
    if (!open) return;
    const stored = getAugmentConfig();
    setProvider(stored?.provider ?? "gemini");
    setKeyInput(stored?.apiKey ?? "");
    setModelInput(stored?.model ?? "");
    setShowKey(false);
    setTest({ phase: "idle" });
  }, [open]);

  // esc closes; focus enters the panel and returns to the opener
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) {
      panel.querySelector<HTMLInputElement>("input")?.focus();
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus();
    };
  }, [open]);

  if (!open) return null;

  const key = keyInput.trim();
  const keyLooksOff = key.length > 0 && !looksLikeKey(provider, key);
  const savedModel = cfg ? (cfg.model ?? DEFAULT_MODEL[cfg.provider]) : DEFAULT_MODEL[provider];

  function persistForm(): void {
    if (!key) return;
    saveAugmentConfig({ provider, apiKey: key, model: modelInput.trim() || undefined });
  }

  function remove(): void {
    clearAugmentConfig();
    setKeyInput("");
    setModelInput("");
    setShowKey(false);
    setTest({ phase: "idle" });
  }

  async function runTest(): Promise<void> {
    // test what's on screen — persist the typed key first so the wire sees it
    persistForm();
    setTest({ phase: "testing" });
    try {
      const res = await augmentComplete({ user: "Reply with the single word: online" });
      setTest({ phase: "online", text: res.text.trim().replace(/\s+/g, " ").slice(0, 60) });
    } catch (err) {
      setTest(
        err instanceof AugmentError
          ? { phase: "error", message: err.message, kind: err.kind }
          : { phase: "error", message: "the test call failed — try again", kind: "server" }
      );
    }
  }

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-void/80 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Augment — optional AI layer settings"
        ref={panelRef}
        className="modal-panel glass-strong hud-corners rounded-xl p-6 max-w-lg w-full"
        onClick={(e) => e.stopPropagation()}
      >
        {/* violet top hairline — the layer's accent, not the engine's cyan */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 h-px w-full"
          style={{ background: "linear-gradient(90deg, rgba(167,139,250,0.5), transparent 60%)" }}
        />

        {/* header */}
        <p className="mono text-[11px] uppercase tracking-hud text-violet-300/90 mb-1.5 flex items-center gap-2">
          <span aria-hidden="true">✦</span> augment — optional ai layer
        </p>
        <p className="text-[13px] text-dim leading-relaxed">
          Dendrite&rsquo;s diagnostic engine is deterministic and runs fully without this. A key
          only adds optional AI reads (storm deep-dives and a report executive read). The key
          stays in this browser&rsquo;s local storage and calls go straight from your browser to
          the provider — this app&rsquo;s server never sees it.
        </p>

        {/* provider — segmented mono control */}
        <div className="mt-5" role="radiogroup" aria-label="AI provider">
          <p className="mono text-[10px] uppercase tracking-hud text-faint mb-2">provider</p>
          <div className="grid grid-cols-2 gap-2">
            {PROVIDERS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={provider === p.id}
                onClick={() => setProvider(p.id)}
                className={`mono text-[12px] uppercase tracking-[0.16em] py-2.5 rounded-lg border transition-colors duration-200 active:scale-[0.98] ${
                  provider === p.id
                    ? "border-violet-400/60 bg-violet-400/10 text-violet-200 shadow-glow-violet"
                    : "border-subline text-faint hover:text-dim hover:border-strongline"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* key input — password field with a show/hide eye */}
        <div className="mt-4">
          <label htmlFor="augment-key" className="mono text-[10px] uppercase tracking-hud text-faint mb-2 block">
            api key
          </label>
          <div className="relative">
            <input
              id="augment-key"
              type={showKey ? "text" : "password"}
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              placeholder={provider === "gemini" ? "AIza… paste your gemini key" : "sk-… paste your openai key"}
              className="w-full bg-inset border border-subline rounded-lg pl-3 pr-10 py-2.5 mono text-[12px] text-ink placeholder:text-faint focus:outline-none focus:border-violet-400/60 transition-colors duration-200"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? "Hide the key" : "Show the key"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-faint hover:text-violet-300 transition-colors duration-200"
            >
              <EyeIcon off={!showKey} />
            </button>
          </div>
          {keyLooksOff && (
            <p className="mono text-[10px] text-amber-400/90 mt-2 leading-relaxed">
              this doesn&rsquo;t look like a typical {provider} key — you can still save and test it
            </p>
          )}
        </div>

        {/* optional model override */}
        <div className="mt-4">
          <label htmlFor="augment-model" className="mono text-[10px] uppercase tracking-hud text-faint mb-2 block">
            model — optional
          </label>
          <input
            id="augment-model"
            type="text"
            value={modelInput}
            onChange={(e) => setModelInput(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            placeholder={DEFAULT_MODEL[provider]}
            className="w-full bg-inset border border-subline rounded-lg px-3 py-2.5 mono text-[12px] text-ink placeholder:text-faint focus:outline-none focus:border-violet-400/60 transition-colors duration-200"
          />
        </div>

        {/* actions — save / remove / test */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={persistForm}
            disabled={!key}
            className="mono text-[11px] px-3 py-2 rounded-lg border border-violet-400/50 bg-violet-400/10 text-violet-200 hover:bg-violet-400/20 hover:border-violet-400/70 transition-colors duration-200 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            save key
          </button>
          <button
            type="button"
            onClick={() => void runTest()}
            disabled={test.phase === "testing"}
            className="mono text-[11px] px-3 py-2 rounded-lg border border-subline text-dim hover:text-violet-200 hover:border-violet-400/50 transition-colors duration-200 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            test connection
          </button>
          {cfg && (
            <button
              type="button"
              onClick={remove}
              className="mono text-[11px] px-3 py-2 rounded-lg border border-subline text-faint hover:text-rose-300 hover:border-rose-400/40 transition-colors duration-200 active:scale-[0.98] ml-auto"
            >
              remove key
            </button>
          )}
        </div>

        {/* test status line */}
        <div className="mt-3 min-h-[18px]" aria-live="polite">
          {test.phase === "testing" && (
            <p className="mono text-[11px] text-faint flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block w-1.5 h-1.5 rounded-full bg-violet-400 animate-tick"
              />
              testing…
            </p>
          )}
          {test.phase === "online" && (
            <p className="mono text-[11px] text-lime-300">
              <span className="uppercase tracking-[0.08em]">online</span>
              {test.text ? ` — replied “${test.text}”` : ""}
            </p>
          )}
          {test.phase === "error" && (
            <p
              className={`mono text-[11px] leading-relaxed ${
                test.kind === "auth" || test.kind === "quota" ? "text-rose-400" : "text-amber-400"
              }`}
            >
              {test.message}
            </p>
          )}
        </div>

        {/* saved-state status line */}
        <p className={`mono text-[11px] mt-1 ${cfg ? "text-violet-300" : "text-faint"}`}>
          {cfg
            ? `${cfg.provider} key saved · model ${savedModel}`
            : "no key — deterministic engine only"}
        </p>

        {/* provider links — both, small and dim */}
        <div className="mt-4 flex flex-col gap-1.5">
          {PROVIDERS.map((p) => (
            <a
              key={p.id}
              href={p.url}
              target="_blank"
              rel="noreferrer"
              className="mono text-[10px] text-faint hover:text-violet-300 underline underline-offset-2 decoration-subline transition-colors duration-200 w-fit"
            >
              {p.urlLabel}
            </a>
          ))}
        </div>

        <button onClick={onClose} className="btn-ghost w-full justify-center mt-5">
          close
        </button>
      </div>
    </div>
  );
}
