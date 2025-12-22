"use client";

/**
 * Reveal — IntersectionObserver-driven entrance. Rise + fade on a spring-ish
 * curve (cubic-bezier(.16,1,.3,1), 600ms), fires once per mount.
 * `staggerMs` wraps each direct child in its own cell, offset by index.
 * Reduced motion / no observer support: content renders instantly.
 */
import {
  Children,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

const EASE = "cubic-bezier(.16,1,.3,1)";
const DURATION = 600;

/** useLayoutEffect that stays silent during SSR. */
const useIsoLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

function cellStyle(shown: boolean, delayMs: number, reduced: boolean): CSSProperties {
  const visible = shown || reduced;
  return {
    opacity: visible ? 1 : 0,
    transform: visible ? "none" : "translateY(24px)",
    transition: reduced
      ? "none"
      : `opacity ${DURATION}ms ${EASE}, transform ${DURATION}ms ${EASE}`,
    transitionDelay: `${delayMs}ms`,
    willChange: shown ? "auto" : "opacity, transform",
  };
}

export default function Reveal({
  children,
  delay = 0,
  staggerMs,
  className = "",
  style,
}: {
  children: ReactNode;
  /** ms before this element's transition starts (non-stagger mode) */
  delay?: number;
  /** when set, each direct child gets its own cell, offset i × staggerMs */
  staggerMs?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  const [reduced, setReduced] = useState(false);

  useIsoLayoutEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced || typeof IntersectionObserver === "undefined") {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            setShown(true);
            io.disconnect();
          }
        }
      },
      { threshold: 0.15 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);

  const stateClass = shown || reduced ? "reveal-visible" : "reveal-hidden";
  const step = staggerMs ?? 0;
  const kids = staggerMs != null ? Children.toArray(children) : null;

  if (kids) {
    return (
      <div ref={ref} className={className} style={style}>
        {kids.map((child, i) => (
          <div
            key={i}
            className={stateClass}
            style={cellStyle(shown, delay + i * step, reduced)}
          >
            {child}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className={`${stateClass}${className ? ` ${className}` : ""}`}
      style={{ ...cellStyle(shown, delay, reduced), ...style }}
    >
      {children}
    </div>
  );
}
