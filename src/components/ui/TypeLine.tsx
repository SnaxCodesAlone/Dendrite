"use client";

/**
 * TypeLine — typewriter text with a blinking block caret (WAAPI blink).
 * Screen readers get the full line up front via an sr-only copy.
 * Reduced motion: the full line appears instantly, caret stays solid.
 */
import { useEffect, useRef, useState } from "react";

export default function TypeLine({
  text,
  speed = 26,
  startDelay = 0,
  caret = true,
  className = "",
  onDone,
}: {
  text: string;
  /** ms per character */
  speed?: number;
  /** ms before the first character */
  startDelay?: number;
  /** show the block caret */
  caret?: boolean;
  className?: string;
  /** fires when the line finishes typing */
  onDone?: () => void;
}) {
  const [count, setCount] = useState(0);
  const caretRef = useRef<HTMLSpanElement>(null);
  const doneRef = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  // typing
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setCount(text.length);
      doneRef.current?.();
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const elapsed = now - t0 - startDelay;
      const n = elapsed <= 0 ? 0 : Math.min(text.length, Math.floor(elapsed / speed));
      setCount(n);
      if (n < text.length) {
        raf = requestAnimationFrame(step);
      } else {
        doneRef.current?.();
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [text, speed, startDelay]);

  // caret blink — hard on/off steps, no fades
  useEffect(() => {
    const el = caretRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const anim = el.animate(
      [
        { opacity: 1, offset: 0 },
        { opacity: 1, offset: 0.5 },
        { opacity: 0.1, offset: 0.5 },
        { opacity: 0.1, offset: 1 },
      ],
      { duration: 900, iterations: Infinity }
    );
    return () => anim.cancel();
  }, [caret]);

  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{text.slice(0, count)}</span>
      {caret && (
        <span
          ref={caretRef}
          aria-hidden="true"
          className="ml-[0.15em] inline-block h-[1em] w-[0.55em] translate-y-[0.12em] rounded-[1px] bg-[#22D3EE]"
          style={{ boxShadow: "0 0 8px rgba(34, 211, 238, 0.55)" }}
        />
      )}
    </span>
  );
}
