import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export const CURSOR_TRAIL_STORAGE_KEY = 'argus_cursor_trail';
export const CURSOR_TRAIL_EVENT = 'argus:cursor-trail-change';

const DARK_COLORS = ['#ffe9a8', '#ffd76a', '#f0b347', '#d99b38'] as const;
const LIGHT_COLORS = ['#8a5a12', '#6f4708', '#b87e24', '#9a6312'] as const;

const MAX_PARTICLES = 120;
const MAX_TRAIL_POINTS = 11;
const TRAIL_LIFE_MS = 170;
const LIGHT_SURFACE_SELECTOR =
  '.epifania-book-scroll, [data-cursor-surface="light"], textarea[aria-label="Texto da caderneta de campo"]';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  lightSurface: boolean;
}

interface TrailPoint {
  x: number;
  y: number;
  life: number;
  lightSurface: boolean;
}

export function isCursorTrailEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(CURSOR_TRAIL_STORAGE_KEY);
    return raw !== '0' && raw !== 'false';
  } catch {
    return true;
  }
}

export function setCursorTrailEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CURSOR_TRAIL_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // fallback silencioso se localStorage estiver bloqueado
  }
  window.dispatchEvent(new Event(CURSOR_TRAIL_EVENT));
}

function detectLightSurface(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest(LIGHT_SURFACE_SELECTOR)) return true;
  const cls = target.className;
  if (typeof cls === 'string' && cls.includes('bg-[#ffffff]')) return true;
  return false;
}

/**
 * Rastro de poeira dourada / fagulhas de latão via <canvas> 2D (zero re-render).
 * - Camada fixed inset-0 pointer-events-none z-[99] logo abaixo do CustomCursor (z-[100]).
 * - Interpola movimentos rápidos, aplica deriva lateral + flutuação suave para cima.
 * - Zero CPU em repouso: o loop requestAnimationFrame para automaticamente quando vazio.
 * - Desativado em dispositivos sem mouse fino (any-pointer: fine) ou com prefers-reduced-motion.
 */
export const CursorGoldTrail: React.FC = () => {
  const [active, setActive] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (typeof window === 'undefined' || !window.matchMedia) return;

    // `any-pointer: fine` cobre notebooks com tela touch + mouse conectado
    // (onde o ponteiro principal pode ser reportado como coarse).
    const pointerMq = window.matchMedia('(any-pointer: fine)');
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');

    const evaluate = () => {
      const allowed =
        pointerMq.matches && !motionMq.matches && isCursorTrailEnabled();
      setActive(allowed);
    };

    evaluate();
    pointerMq.addEventListener?.('change', evaluate);
    motionMq.addEventListener?.('change', evaluate);
    window.addEventListener(CURSOR_TRAIL_EVENT, evaluate);
    window.addEventListener('storage', evaluate);

    return () => {
      pointerMq.removeEventListener?.('change', evaluate);
      motionMq.removeEventListener?.('change', evaluate);
      window.removeEventListener(CURSOR_TRAIL_EVENT, evaluate);
      window.removeEventListener('storage', evaluate);
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    const canvas = document.getElementById(
      'epi-cursor-gold-trail'
    ) as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles: Particle[] = [];
    const trail: TrailPoint[] = [];
    let rafId: number | null = null;
    let lastFrameTime = 0;
    let lastX = 0;
    let lastY = 0;
    let hasLast = false;
    let lastTarget: EventTarget | null = null;
    let cachedLightSurface = false;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const makeParticle = (
      x: number,
      y: number,
      burst: boolean,
      lightSurface: boolean
    ): Particle => {
      const palette = lightSurface ? LIGHT_COLORS : DARK_COLORS;
      const color = palette[Math.floor(Math.random() * palette.length)];
      const maxLife = burst
        ? 300 + Math.random() * 220
        : 350 + Math.random() * 300;

      if (burst) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 35 + Math.random() * 85;
        return {
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 12,
          size: 1.6 + Math.random() * 1.9,
          color,
          life: maxLife,
          maxLife,
          lightSurface,
        };
      }

      // Poeira iluminada: deriva lateral leve e flutuação suave para cima
      return {
        x: x + (Math.random() - 0.5) * 3,
        y: y + (Math.random() - 0.5) * 3,
        vx: (Math.random() - 0.5) * 20,
        vy: -(8 + Math.random() * 18),
        size: 1.5 + Math.random() * 1.7,
        color,
        life: maxLife,
        maxLife,
        lightSurface,
      };
    };

    const spawnParticle = (
      x: number,
      y: number,
      burst: boolean,
      lightSurface: boolean
    ) => {
      if (particles.length >= MAX_PARTICLES) {
        particles.shift();
      }
      particles.push(makeParticle(x, y, burst, lightSurface));
    };

    const renderFrame = (now: number) => {
      rafId = null;
      const dt = lastFrameTime ? Math.min(now - lastFrameTime, 48) : 16.67;
      lastFrameTime = now;
      const stepSec = dt / 1000;

      ctx.clearRect(0, 0, width, height);

      // Rastro luminoso fino conectando os últimos pontos do cursor
      for (let i = trail.length - 1; i >= 0; i--) {
        trail[i].life -= dt;
        if (trail[i].life <= 0) {
          trail.splice(i, 1);
        }
      }

      if (trail.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < trail.length; i++) {
          const a = trail[i - 1];
          const b = trail[i];
          const progress = i / trail.length;
          const lifeRatio = Math.max(0, Math.min(a.life, b.life) / TRAIL_LIFE_MS);
          const alpha = Math.min(0.45, lifeRatio * progress * 0.45);
          if (alpha <= 0.005) continue;

          ctx.strokeStyle = b.lightSurface
            ? `rgba(184, 126, 36, ${alpha.toFixed(3)})`
            : `rgba(244, 208, 111, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1 + progress * 1.2;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Partículas de poeira dourada
      let usingLighter = false;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }

        const drag = Math.pow(0.92, stepSec * 60);
        p.vx *= drag;
        p.vy = p.vy * drag - 4 * stepSec; // empuxo suave contínuo
        p.x += p.vx * stepSec;
        p.y += p.vy * stepSec;

        const ratio = p.life / p.maxLife;
        const radius = p.size * (0.35 + ratio * 0.65);

        const wantLighter = !p.lightSurface;
        if (wantLighter !== usingLighter) {
          ctx.globalCompositeOperation = wantLighter ? 'lighter' : 'source-over';
          usingLighter = wantLighter;
        }

        ctx.globalAlpha = Math.max(
          0,
          Math.min(p.lightSurface ? 0.9 : 0.94, ratio * 1.15)
        );
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      if (particles.length > 0 || trail.length > 0) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        lastFrameTime = 0;
      }
    };

    const ensureLoop = () => {
      if (rafId === null) {
        lastFrameTime = 0;
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const isLightAtTarget = (target: EventTarget | null): boolean => {
      if (target === lastTarget) return cachedLightSurface;
      lastTarget = target;
      cachedLightSurface = detectLightSurface(target);
      return cachedLightSurface;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      const x = event.clientX;
      const y = event.clientY;
      const lightSurface = isLightAtTarget(event.target);

      if (!hasLast) {
        hasLast = true;
        lastX = x;
        lastY = y;
        trail.push({ x, y, life: TRAIL_LIFE_MS, lightSurface });
        spawnParticle(x, y, false, lightSurface);
        ensureLoop();
        return;
      }

      const dx = x - lastX;
      const dy = y - lastY;
      const dist = Math.hypot(dx, dy);
      if (dist < 2) {
        ensureLoop();
        return;
      }

      // Interpola pontos em movimentos rápidos para não deixar buracos
      const spacing = 7;
      const steps = Math.min(10, Math.max(1, Math.floor(dist / spacing)));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const ix = lastX + dx * t;
        const iy = lastY + dy * t;
        if (i === steps || i % 2 === 0 || dist > 18) {
          spawnParticle(ix, iy, false, lightSurface);
        }
      }

      lastX = x;
      lastY = y;
      trail.push({ x, y, life: TRAIL_LIFE_MS, lightSurface });
      if (trail.length > MAX_TRAIL_POINTS) {
        trail.shift();
      }
      ensureLoop();
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      const x = event.clientX;
      const y = event.clientY;
      const lightSurface = isLightAtTarget(event.target);
      const count = 6 + Math.floor(Math.random() * 5); // 6–10 fagulhas
      for (let i = 0; i < count; i++) {
        spawnParticle(x, y, true, lightSurface);
      }
      ensureLoop();
    };

    const onPointerLeave = () => {
      hasLast = false;
      lastTarget = null;
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('blur', onPointerLeave);

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('blur', onPointerLeave);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [active]);

  if (!mounted || !active || typeof document === 'undefined') return null;

  return createPortal(
    <canvas
      id="epi-cursor-gold-trail"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[99]"
    />,
    document.body
  );
};
