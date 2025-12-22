"use client";

/**
 * Ticker — counts a number up when it scrolls into view. rAF + easeOutExpo,
 * tabular-nums, en-US locale formatting. Later `value` changes animate from
 * wherever the count currently is. Reduced motion: snaps to the value.
 */
import { useEffect, useRef, useState } from "react";

const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

export default function Ticker({
  value,
  duration = 1400,
  decimals = 0,
  prefix = "",
  suffix = "",
  className = "",
}: {
  value: number;
  /** count-up duration, ms */
  duration?: number;
  /** fractional digits to render */
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(0);
  const valueRef = useRef(value);
  const durationRef = useRef(duration);
  const shownRef = useRef(0); // last rendered number (animation source)
  const startedRef = useRef(false); // revealed at least once
  const rafRef = useRef(0);
  const reducedRef = useRef(false);
  const runRef = useRef<(from: number, to: number) => void>(() => {});

  // mount: wait for view, then count up from zero
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    reducedRef.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const run = (from: number, to: number) => {
      cancelAnimationFrame(rafRef.current);
      shownRef.current = from;
      setDisplay(from);
      if (reducedRef.current || durationRef.current <= 0 || from === to) {
        shownRef.current = to;
        setDisplay(to);
        return;
      }
      const t0 = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / durationRef.current);
        const v = from + (to - from) * easeOutExpo(t);
        shownRef.current = v;
        setDisplay(v);
        if (t < 1) rafRef.current = requestAnimationFrame(step);
      };
      rafRef.current = requestAnimationFrame(step);
    };
    runRef.current = run;

    if (reducedRef.current || typeof IntersectionObserver === "undefined") {
      startedRef.current = true;
      run(0, valueRef.current);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            startedRef.current = true;
            run(0, valueRef.current);
            io.disconnect();
          }
        }
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(rafRef.current);
    };
    // mount-only: `value` updates flow through the effect below
  }, []);

  // live value changes animate from the current count
  useEffect(() => {
    valueRef.current = value;
    if (startedRef.current) runRef.current(shownRef.current, value);
  }, [value]);

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  return (
    <span
      ref={ref}
      className={className}
      style={{ fontVariantNumeric: "tabular-nums" }}
    >
      {prefix}
      {display.toLocaleString("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}
      {suffix}
    </span>
  );
}
