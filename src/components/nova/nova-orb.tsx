"use client";

import { useEffect, useRef, type MutableRefObject } from "react";

export type OrbState = "idle" | "listening" | "thinking" | "speaking" | "error";

type Props = {
  state: OrbState;
  size: number;
  /** 0–1 microphone level, read every frame while listening. */
  levelRef?: MutableRefObject<number>;
  reducedMotion?: boolean;
  className?: string;
};

const PALETTE: Record<OrbState, [string, string, string]> = {
  idle: ["#F2A93B", "#2EB5AA", "#4FD1C5"],
  listening: ["#4FD1C5", "#2EB5AA", "#A8EBE2"],
  thinking: ["#F4B24A", "#FF8A6B", "#2EB5AA"],
  speaking: ["#5bffc8", "#4FD1C5", "#F2A93B"],
  error: ["#ff7a7a", "#ffb36b", "#F2A93B"],
};

/**
 * Nova's animated core, drawn on a canvas: a glowing nucleus, a sound-reactive
 * waveform ring, orbiting arcs and a particle halo. Purely decorative (aria-hidden).
 */
export default function NovaOrb({ state, size, levelRef, reducedMotion, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  // With motion reduced the orb draws one still frame, redrawn when the state changes.
  const stillKey = reducedMotion ? state : "animated";

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const c = size / 2;
    const R = size * 0.27;
    const particles = Array.from({ length: Math.round(size / 5) }, (_, i) => ({
      a: (i / (size / 5)) * Math.PI * 2 + Math.random(),
      r: R * (1.35 + Math.random() * 0.55),
      s: 0.15 + Math.random() * 0.5,
      z: Math.random(),
    }));

    let frame = 0;
    let energy = 0;
    const t0 = performance.now();

    const draw = (now: number) => {
      const t = reducedMotion ? 0 : (now - t0) / 1000;
      const st = stateRef.current;
      const [c1, c2, c3] = PALETTE[st];

      const mic = levelRef?.current ?? 0;
      const target =
        st === "listening" ? 0.25 + mic * 1.4 :
        st === "speaking" ? 0.35 + 0.3 * Math.abs(Math.sin(t * 7.3) * Math.sin(t * 3.1)) :
        st === "thinking" ? 0.3 : st === "error" ? 0.15 : 0.12;
      energy += (target - energy) * 0.12;

      ctx.clearRect(0, 0, size, size);

      // Outer glow
      const glow = ctx.createRadialGradient(c, c, R * 0.2, c, c, size * 0.5);
      glow.addColorStop(0, hexA(c1, 0.35 + energy * 0.3));
      glow.addColorStop(0.45, hexA(c2, 0.12 + energy * 0.1));
      glow.addColorStop(1, hexA(c2, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, size, size);

      // Particle halo
      for (const p of particles) {
        const speed = st === "thinking" ? 1.8 : 0.4;
        const a = p.a + t * p.s * speed;
        const rr = p.r + Math.sin(t * 1.3 + p.a * 3) * R * 0.05 + energy * R * 0.25;
        const x = c + Math.cos(a) * rr;
        const y = c + Math.sin(a) * rr * 0.92;
        ctx.fillStyle = hexA(p.z > 0.5 ? c3 : c1, 0.25 + p.z * 0.6);
        ctx.beginPath();
        ctx.arc(x, y, 0.6 + p.z * 1.4 * (size / 220), 0, Math.PI * 2);
        ctx.fill();
      }

      // Orbiting arcs
      ctx.lineCap = "round";
      for (let k = 0; k < 3; k++) {
        const rot = t * (0.5 + k * 0.35) * (k % 2 ? -1 : 1) * (st === "thinking" ? 3 : 1);
        ctx.strokeStyle = hexA([c1, c2, c3][k], 0.55 - k * 0.1);
        ctx.lineWidth = Math.max(1, size / 160) * (1.6 - k * 0.3);
        ctx.beginPath();
        const rr = R * (1.18 + k * 0.12);
        ctx.ellipse(c, c, rr, rr * (0.96 - k * 0.04), rot, 0, Math.PI * (0.55 + 0.25 * k));
        ctx.stroke();
      }

      // Waveform ring
      ctx.beginPath();
      const steps = 120;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const wave =
          Math.sin(a * 6 + t * 3.2) * 0.5 +
          Math.sin(a * 11 - t * 4.7) * 0.3 +
          Math.sin(a * 3 + t * 1.7) * 0.2;
        const rr = R * (1.02 + wave * energy * 0.22);
        const x = c + Math.cos(a) * rr;
        const y = c + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const ring = ctx.createLinearGradient(c - R, c - R, c + R, c + R);
      ring.addColorStop(0, c1);
      ring.addColorStop(0.5, c3);
      ring.addColorStop(1, c2);
      ctx.strokeStyle = ring;
      ctx.lineWidth = Math.max(1.5, size / 110);
      ctx.shadowColor = c3;
      ctx.shadowBlur = size / 18;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Nucleus
      const pulse = 1 + Math.sin(t * 2) * 0.03 + energy * 0.12;
      const core = ctx.createRadialGradient(c - R * 0.25, c - R * 0.3, R * 0.05, c, c, R * 0.9 * pulse);
      core.addColorStop(0, "rgba(255,255,255,0.95)");
      core.addColorStop(0.25, hexA(c3, 0.9));
      core.addColorStop(0.65, hexA(c1, 0.75));
      core.addColorStop(1, hexA(c2, 0.05));
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(c, c, R * 0.9 * pulse, 0, Math.PI * 2);
      ctx.fill();

      if (!reducedMotion) frame = requestAnimationFrame(draw);
    };

    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [size, reducedMotion, levelRef, stillKey]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className}
      style={{ width: size, height: size }}
    />
  );
}

function hexA(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
