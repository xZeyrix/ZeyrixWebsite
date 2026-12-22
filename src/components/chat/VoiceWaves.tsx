"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Each ring lags behind the previous one, so loudness travels outwards. */
const RING_DELAY_FRAMES = 7;
const RING_COUNT = 3;

type VoiceWavesProps = {
  /** Current loudness, 0..1. Read every frame, outside of React rendering. */
  getLevel: () => number;
  /** How far the outer ring travels, as a fraction of the element size. */
  spread: number;
  /** How much the content itself grows with the voice. */
  pulse?: number;
  children: ReactNode;
};

export function VoiceWaves({
  getLevel,
  spread,
  pulse = 0,
  children,
}: VoiceWavesProps) {
  const ringsRef = useRef<(HTMLSpanElement | null)[]>([]);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const history = new Array<number>(RING_COUNT * RING_DELAY_FRAMES).fill(0);
    let smooth = 0;
    let frame = 0;

    const draw = () => {
      const level = getLevel();
      // Fast attack, slow release: follows the syllables without flickering
      smooth += (level - smooth) * (level > smooth ? 0.5 : 0.12);
      history.pop();
      history.unshift(smooth);

      ringsRef.current.forEach((ring, i) => {
        if (!ring) return;
        const value = history[i * RING_DELAY_FRAMES] ?? 0;
        const scale = still ? 1.15 : 1 + value * spread * ((i + 1) / RING_COUNT);
        ring.style.transform = `scale(${scale})`;
        ring.style.opacity = String(Math.min(1, value * 1.6) * (0.7 - i * 0.2));
      });
      if (contentRef.current && !still) {
        contentRef.current.style.transform = `scale(${1 + smooth * pulse})`;
      }
      frame = requestAnimationFrame(draw);
    };

    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [getLevel, spread, pulse]);

  return (
    <div className="relative flex items-center justify-center">
      {Array.from({ length: RING_COUNT }, (_, i) => (
        <span
          key={i}
          ref={(el) => {
            ringsRef.current[i] = el;
          }}
          aria-hidden
          className="absolute inset-0 rounded-full border-2 border-primary bg-primary/10 pointer-events-none opacity-0"
        />
      ))}
      <div ref={contentRef} className="relative flex">
        {children}
      </div>
    </div>
  );
}
