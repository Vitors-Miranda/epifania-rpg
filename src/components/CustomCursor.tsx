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

  if (!portalReady || typeof document === 'undefined') return null;

  return createPortal(
    <div aria-hidden className="epi-cursor-root">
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
