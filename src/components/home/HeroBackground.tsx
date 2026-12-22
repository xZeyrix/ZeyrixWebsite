"use client";

import { useEffect, useRef } from "react";
import { getTheme, subscribeTheme, type Theme } from "@/src/lib/theme";

const LEVELS = 8;

// Цвета уровней: от холодного серого (спокойное состояние) до фирменного жёлтого (под курсором).
// В светлой теме жёлтый — тот же, что и primary на светлом фоне, а серые точки темнее и плотнее.
const PALETTES: Record<Theme, { glow: string; levels: { fill: string; radius: number }[] }> = {
  dark: buildPalette([120, 120, 130], [255, 214, 0], 0.1),
  light: buildPalette([110, 110, 122], [196, 138, 0], 0.18),
};

function buildPalette(from: number[], to: number[], baseAlpha: number) {
  const levels = Array.from({ length: LEVELS + 1 }, (_, i) => {
    const u = i / LEVELS;
    const [r, g, b] = from.map((value, k) => Math.round(value + (to[k] - value) * u));
    const a = baseAlpha + (1 - baseAlpha) * u;
    return { fill: `rgba(${r},${g},${b},${a.toFixed(3)})`, radius: 0.8 + 1.7 * u };
  });
  return { glow: to.join(","), levels };
}

type Ripple = { x: number; y: number; t0: number };

/**
 * Интерактивный фон hero: решётка точек с пружинной физикой.
 * - курсор подсвечивает и отталкивает точки, за ним тянется мягкое свечение;
 * - клик/тап запускает кольцевую волну, которая раскачивает решётку;
 * - без взаимодействия свет сам плавает по секции, логотип слегка "дышит" и двигается параллаксом;
 * - на мобильных точек меньше и они крупнее; при prefers-reduced-motion рисуется один статичный кадр.
 */
export function HeroBackground() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const logoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const logo = logoRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !logo || !ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let palette = PALETTES[getTheme()];

    let w = 0;
    let h = 0;
    let compact = false;
    let count = 0;
    let hx = new Float32Array(0);
    let hy = new Float32Array(0);
    let px = new Float32Array(0);
    let py = new Float32Array(0);
    let vx = new Float32Array(0);
    let vy = new Float32Array(0);

    const ripples: Ripple[] = [];
    const buckets: number[][] = Array.from({ length: LEVELS + 1 }, () => []);

    // Целевая точка света: курсор, последний тап или автономное блуждание.
    const pointer = { x: 0, y: 0, inside: false, holdUntil: 0 };
    const glow = { x: 0, y: 0, strength: 0.3 };
    let logoKick = 0;
    let t = 0;

    function resize() {
      const rect = wrap!.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      if (w === 0 || h === 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.round(w * dpr);
      canvas!.height = Math.round(h * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

      compact = w < 640;
      const step = compact ? 40 : 30;
      const cols = Math.ceil(w / step) + 1;
      const rows = Math.ceil(h / step) + 1;
      const offX = (w - (cols - 1) * step) / 2;
      const offY = (h - (rows - 1) * step) / 2;
      count = cols * rows;
      hx = new Float32Array(count);
      hy = new Float32Array(count);
      px = new Float32Array(count);
      py = new Float32Array(count);
      vx = new Float32Array(count);
      vy = new Float32Array(count);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          hx[i] = px[i] = offX + c * step;
          hy[i] = py[i] = offY + r * step;
        }
      }
      if (!pointer.inside) {
        glow.x = w / 2;
        glow.y = h / 2;
      }
    }

    function draw(dt: number) {
      const radius = compact ? 110 : 170; // зона отталкивания
      const glowRadius = compact ? 170 : 260; // зона подсветки
      const cx = w / 2;
      const cy = h / 2;
      const maskR = Math.min(w, h) * 0.55;

      // Куда светить: пользователь сильнее, автономный режим мягче.
      let tx: number;
      let ty: number;
      let ts: number;
      if (pointer.inside || t < pointer.holdUntil) {
        tx = pointer.x;
        ty = pointer.y;
        ts = 1;
      } else {
        tx = w * (0.5 + 0.32 * Math.sin(t * 0.23));
        ty = h * (0.5 + 0.26 * Math.sin(t * 0.31 + 1));
        ts = 0.3;
      }
      const follow = 1 - Math.pow(0.001, dt / 1000);
      glow.x += (tx - glow.x) * follow;
      glow.y += (ty - glow.y) * follow;
      glow.strength += (ts - glow.strength) * follow;

      for (let k = ripples.length - 1; k >= 0; k--) {
        if (t - ripples[k].t0 > 2.8) ripples.splice(k, 1);
      }

      const f = Math.min(dt / 16.67, 2);
      const damping = Math.pow(0.86, f);
      for (const b of buckets) b.length = 0;

      for (let i = 0; i < count; i++) {
        let ax = (hx[i] - px[i]) * 0.055;
        let ay = (hy[i] - py[i]) * 0.055;

        const dx = px[i] - glow.x;
        const dy = py[i] - glow.y;
        const dg = Math.sqrt(dx * dx + dy * dy);
        if (dg < radius && dg > 0.01) {
          const push = Math.pow(1 - dg / radius, 2) * 3.2 * glow.strength;
          ax += (dx / dg) * push;
          ay += (dy / dg) * push;
        }

        for (const rp of ripples) {
          const age = t - rp.t0;
          const rx = px[i] - rp.x;
          const ry = py[i] - rp.y;
          const rd = Math.sqrt(rx * rx + ry * ry);
          const off = Math.abs(rd - age * 420);
          if (off < 80 && rd > 0.01) {
            const push = (1 - off / 80) * 5 * Math.exp(-age * 1.5);
            ax += (rx / rd) * push;
            ay += (ry / rd) * push;
          }
        }

        vx[i] = (vx[i] + ax * f) * damping;
        vy[i] = (vy[i] + ay * f) * damping;
        px[i] += vx[i] * f;
        py[i] += vy[i] * f;

        // Яркость: бегущая волна + свет курсора + "энергия" смещения.
        const ddx = hx[i] - cx;
        const ddy = hy[i] - cy;
        const dc = Math.sqrt(ddx * ddx + ddy * ddy);
        const wave = 0.5 + 0.5 * Math.sin(dc * 0.011 - t * 0.9);
        const near = dg < glowRadius ? Math.pow(1 - dg / glowRadius, 2) : 0;
        const mx = px[i] - hx[i];
        const my = py[i] - hy[i];
        const energy = Math.min(1, Math.sqrt(mx * mx + my * my) / 28);
        // В центре, под текстом, фон спокойнее.
        const mask = 0.4 + 0.6 * Math.min(1, dc / maskR);
        const lv = (0.16 * wave * wave + 0.85 * near * glow.strength + 0.6 * energy) * mask;
        buckets[Math.min(LEVELS, Math.round(lv * LEVELS))].push(i);
      }

      ctx!.clearRect(0, 0, w, h);

      // Мягкое свечение за курсором.
      const gr = glowRadius * 1.4;
      const grad = ctx!.createRadialGradient(glow.x, glow.y, 0, glow.x, glow.y, gr);
      grad.addColorStop(0, `rgba(${palette.glow},${(0.11 * glow.strength).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${palette.glow},0)`);
      ctx!.fillStyle = grad;
      ctx!.fillRect(0, 0, w, h);

      // Кольца волн.
      for (const rp of ripples) {
        const age = t - rp.t0;
        ctx!.beginPath();
        ctx!.arc(rp.x, rp.y, age * 420, 0, Math.PI * 2);
        ctx!.strokeStyle = `rgba(${palette.glow},${(0.35 * Math.exp(-age * 1.6)).toFixed(3)})`;
        ctx!.lineWidth = 1.2;
        ctx!.stroke();
      }

      // Точки: по одной отрисовке на уровень яркости.
      const scale = compact ? 1.15 : 1;
      for (let b = 0; b <= LEVELS; b++) {
        const list = buckets[b];
        if (list.length === 0) continue;
        const style = palette.levels[b];
        ctx!.fillStyle = style.fill;
        ctx!.beginPath();
        const rad = style.radius * scale;
        for (let n = 0; n < list.length; n++) {
          const i = list[n];
          ctx!.moveTo(px[i] + rad, py[i]);
          ctx!.arc(px[i], py[i], rad, 0, Math.PI * 2);
        }
        ctx!.fill();
      }

      // Логотип: дыхание, параллакс за светом и толчок при клике.
      logoKick *= Math.pow(0.9, f);
      const lx = ((glow.x - cx) / w) * -26;
      const ly = ((glow.y - cy) / h) * -26;
      const s = 1 + 0.018 * Math.sin(t * 0.6) + logoKick;
      logo!.style.transform = `translate3d(${lx.toFixed(2)}px, ${ly.toFixed(2)}px, 0) scale(${s.toFixed(4)})`;
    }

    // The canvas is drawn by hand, so CSS cannot recolour it: pick the palette again when the theme changes.
    const unsubscribeTheme = subscribeTheme(() => {
      palette = PALETTES[getTheme()];
      if (reduceMotion) draw(16.67);
    });

    resize();
    if (reduceMotion) {
      draw(16.67);
      const ro = new ResizeObserver(() => {
        resize();
        draw(16.67);
      });
      ro.observe(wrap);
      return () => {
        ro.disconnect();
        unsubscribeTheme();
      };
    }

    let visible = true;
    let raf = 0;
    let last = 0;

    function frame(now: number) {
      raf = 0;
      if (!visible) return;
      const dt = last ? Math.min(now - last, 50) : 16.67;
      last = now;
      t += dt / 1000;
      draw(dt);
      raf = requestAnimationFrame(frame);
    }
    function start() {
      if (raf === 0 && visible && !document.hidden) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    }

    function localPoint(e: PointerEvent) {
      const rect = wrap!.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      return { x, y, inside: x >= 0 && y >= 0 && x <= rect.width && y <= rect.height };
    }
    function onMove(e: PointerEvent) {
      if (e.pointerType === "touch") return;
      const p = localPoint(e);
      pointer.x = p.x;
      pointer.y = p.y;
      pointer.inside = p.inside;
    }
    function onDown(e: PointerEvent) {
      const p = localPoint(e);
      if (!p.inside) return;
      ripples.push({ x: p.x, y: p.y, t0: t });
      if (ripples.length > 4) ripples.shift();
      logoKick = 0.03;
      if (e.pointerType === "touch") {
        pointer.x = p.x;
        pointer.y = p.y;
        pointer.holdUntil = t + 2.2;
      }
    }
    function onLeave() {
      pointer.inside = false;
    }

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
    });
    io.observe(wrap);
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    const onVisibility = () => (document.hidden ? undefined : start());

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", onVisibility);
    start();

    return () => {
      unsubscribeTheme();
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div
      ref={wrapRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      style={{ maskImage: "linear-gradient(to bottom, black 72%, transparent)" }}
    >
      <div
        ref={logoRef}
        className="main-hero absolute inset-0 bg-size-[auto_100%] bg-center bg-no-repeat opacity-[0.07] will-change-transform light:opacity-[0.12]"
      />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-0 bg-radial-[circle_at_center] from-background/90 via-background/40 to-transparent from-10% via-40% to-75%" />
    </div>
  );
}
