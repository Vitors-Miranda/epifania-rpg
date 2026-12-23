import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

type CursorVariant = 'default' | 'pointer' | 'text';

const INTERACTIVE_SELECTOR =
  'a, button, [role="button"], [role="tab"], [data-cursor="pointer"], .epi-hover-card, select, summary, label';
const TEXT_SELECTOR =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]):not([type="color"]), textarea, [contenteditable="true"]';

/**
 * Cursor personalizado da Agência Argus (4px + anel 18px).
 *
 * - Renderizado em portal no document.body (não sofre transform/filter de antepassados).
 * - Contentores externos posicionados só com translate3d(clientX, clientY, 0).
 * - Elementos visuais internos absolutos com translate(-50%, -50%) → centro exato no ponteiro.
 * - Ponto 1:1 instantâneo; anel segue com lerp 0.35 (desligado com reduced motion).
 * - Em campos de texto o cursor nativo (cursor: text) aparece e o anel desaparece.
 * - Desativado em dispositivos touch/coarse.
 */
export const CustomCursor: React.FC = () => {
  const [enabled, setEnabled] = useState<boolean>(false);
  const [portalReady, setPortalReady] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const fine = window.matchMedia('(pointer: fine)');
    const coarse = window.matchMedia('(pointer: coarse)');
    const apply = () => {
      const active = fine.matches && !coarse.matches;
      setEnabled(active);
      setPortalReady(true);
      document.documentElement.classList.toggle('epi-cursor-hidden', active);
    };
    apply();
    fine.addEventListener?.('change', apply);
    coarse.addEventListener?.('change', apply);
    return () => {
      fine.removeEventListener?.('change', apply);
      coarse.removeEventListener?.('change', apply);
      document.documentElement.classList.remove('epi-cursor-hidden');
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const dotHost = document.getElementById('epi-cursor-dot');
    const ringHost = document.getElementById('epi-cursor-ring');
    if (!dotHost || !ringHost) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const st = {
      x: 0,
      y: 0,
      rx: 0,
      ry: 0,
      seen: false,
      visible: false,
      variant: 'default' as CursorVariant,
      pressed: false,
    };

    let hasMoved = false;
    const applyAttrs = () => {
      for (const host of [dotHost, ringHost]) {
        host.dataset.visible =
          st.seen && st.visible && st.variant !== 'text' ? '1' : '0';
        host.dataset.variant = st.variant;
        host.dataset.pressed = st.pressed ? '1' : '0';
      }
    };

    const resolveVariant = (target: EventTarget | null): CursorVariant => {
      if (!(target instanceof Element)) return 'default';
      if (target.closest(TEXT_SELECTOR)) return 'text';
      if (target.closest(INTERACTIVE_SELECTOR)) return 'pointer';
      return 'default';
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      st.x = event.clientX;
      st.y = event.clientY;
      if (!st.seen) {
        st.seen = true;
        st.rx = st.x;
        st.ry = st.y;
      }
      st.visible = true;
      const next = resolveVariant(event.target);
      if (next !== st.variant) st.variant = next;
      // Ponto 1:1 sem esperar o próximo frame; anel salta junto no primeiro movimento.
      dotHost.style.transform = `translate3d(${st.x}px, ${st.y}px, 0)`;
      if (!hasMoved) {
        hasMoved = true;
        ringHost.style.transform = `translate3d(${st.rx}px, ${st.ry}px, 0)`;
      }
      applyAttrs();
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      st.pressed = true;
      applyAttrs();
    };
    const onUp = () => {
      if (!st.pressed) return;
      st.pressed = false;
      applyAttrs();
    };
    const onLeave = () => {
      st.visible = false;
      applyAttrs();
    };
    const onEnter = () => {
      if (st.seen) {
        st.visible = true;
        applyAttrs();
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    document.addEventListener('mouseenter', onEnter);
    window.addEventListener('blur', onLeave);

    let raf = 0;
    const tick = () => {
      if (st.seen) {
        if (reduced) {
          st.rx = st.x;
          st.ry = st.y;
        } else {
          st.rx += (st.x - st.rx) * 0.35;
          st.ry += (st.y - st.ry) * 0.35;
        }
        dotHost.style.transform = `translate3d(${st.x}px, ${st.y}px, 0)`;
        ringHost.style.transform = `translate3d(${st.rx}px, ${st.ry}px, 0)`;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.removeEventListener('mouseleave', onLeave);
      document.removeEventListener('mouseenter', onEnter);
      window.removeEventListener('blur', onLeave);
      window.cancelAnimationFrame(raf);
    };
  }, [enabled]);

  // Rastro de "poeira dourada" em canvas (sem re-renders React).
  useEffect(() => {
    if (!enabled) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = document.getElementById(
      'epi-cursor-fx'
    ) as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const MAX_PARTICLES = 70;
    const COLORS = ['#f4d06f', '#d99b38', '#fff3c4'];
    type Particle = {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      color: string;
      life: number;
      maxLife: number;
    };
    type TrailPoint = { x: number; y: number; life: number };

    const particles: Particle[] = [];
    const trail: TrailPoint[] = [];
    let raf: number | null = null;
    let lastTime = 0;
    let lastEmitX = 0;
    let lastEmitY = 0;
    let hasLast = false;
    let dpr = 1;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 3);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const makeParticle = (
      x: number,
      y: number,
      burst: boolean
    ): Particle => {
      const angle = burst
        ? Math.random() * Math.PI * 2
        : Math.PI * 0.5 + (Math.random() - 0.5) * 1.4;
      const speed = burst
        ? 40 + Math.random() * 110
        : 4 + Math.random() * 22;
      const maxLife = 350 + Math.random() * 300;
      return {
        x,
        y,
        vx: Math.cos(angle) * speed * (burst ? 1 : 0.45),
        vy: Math.sin(angle) * speed,
        size: 1 + Math.random() * 2,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        life: maxLife,
        maxLife,
      };
    };

    const emit = (x: number, y: number, count: number, burst = false) => {
      for (let i = 0; i < count; i++) {
        if (particles.length >= MAX_PARTICLES) particles.shift();
        particles.push(makeParticle(x, y, burst));
      }
      ensureLoop();
    };

    const draw = (dt: number) => {
      ctx.clearRect(0, 0, width, height);
      const step = Math.min(dt, 40) / 16.6667;

      // Mini rastro de linha fina dourada (movimento rápido)
      if (trail.length > 1) {
        ctx.lineCap = 'round';
        for (let i = 1; i < trail.length; i++) {
          const a = trail[i - 1];
          const b = trail[i];
          const alpha = Math.max(0, Math.min(a.life, b.life) / 160) * 0.35;
          if (alpha <= 0.01) continue;
          ctx.strokeStyle = `rgba(244, 208, 111, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        p.vy += 26 * step; // gravidade suave
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx * step;
        p.y += p.vy * step;
        const t = p.life / p.maxLife;
        ctx.globalAlpha = Math.max(0, Math.min(1, t * 1.15));
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.55 + t * 0.45), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      raf = null;
      const dt = lastTime ? now - lastTime : 16;
      lastTime = now;
      for (let i = trail.length - 1; i >= 0; i--) {
        trail[i].life -= dt;
        if (trail[i].life <= 0) trail.splice(i, 1);
      }
      draw(dt);
      if (particles.length > 0 || trail.length > 0) {
        raf = window.requestAnimationFrame(tick);
      } else {
        lastTime = 0;
      }
    };

    const ensureLoop = () => {
      if (raf === null) {
        lastTime = 0;
        raf = window.requestAnimationFrame(tick);
      }
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      const x = event.clientX;
      const y = event.clientY;
      if (!hasLast) {
        hasLast = true;
        lastEmitX = x;
        lastEmitY = y;
        return;
      }
      const dist = Math.hypot(x - lastEmitX, y - lastEmitY);
      if (dist < 5) return;
      lastEmitX = x;
      lastEmitY = y;
      emit(x, y, dist > 22 ? 2 : 1);
      if (dist > 10) {
        trail.push({ x, y, life: 160 });
        if (trail.length > 9) trail.shift();
        ensureLoop();
      }
    };

    const onDown = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      emit(event.clientX, event.clientY, 5 + Math.floor(Math.random() * 4), true);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      if (raf !== null) window.cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, width, height);
    };
  }, [enabled]);

  if (!portalReady || typeof document === 'undefined') return null;

  return createPortal(
    <div aria-hidden className="epi-cursor-root">
      <canvas
        id="epi-cursor-fx"
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 9998,
        }}
      />
      <div id="epi-cursor-dot" className="epi-cursor-host" data-variant="default">
        <div className="epi-cursor__dot" />
      </div>
      <div id="epi-cursor-ring" className="epi-cursor-host" data-variant="default">
        <div className="epi-cursor__ring" />
      </div>
    </div>,
    document.body
  );
};
