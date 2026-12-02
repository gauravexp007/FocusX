import { useEffect } from 'react';
import Lenis from 'lenis';
import { gsap, prefersReducedMotion, ScrollTrigger } from './gsapMotion';

let activeLenis: Lenis | null = null;

export function getLenis(): Lenis | null {
  return activeLenis;
}

/**
 * Smoothly scrolls to top (or any Y coordinate / selector) using Lenis when active,
 * falling back cleanly to native scrollTo if reduced-motion is enabled.
 */
export function lenisScrollTo(
  target: number | string | HTMLElement = 0,
  options?: { immediate?: boolean; duration?: number; offset?: number }
) {
  if (activeLenis) {
    activeLenis.scrollTo(target, {
      immediate: options?.immediate ?? false,
      duration: options?.duration ?? 0.85,
      offset: options?.offset ?? 0,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    });
  } else if (typeof target === 'number') {
    window.scrollTo({ top: target, behavior: options?.immediate ? 'auto' : 'smooth' });
  }
}

/**
 * Mounts Darkroom Engineering's Lenis silky smooth-scroll engine globally,
 * synced frame-for-frame with GSAP's ticker & ScrollTrigger, while automatically
 * preserving native scrolling inside modals, drawers, and nested scroll areas.
 */
export function useLenisSmoothScroll(routeKey?: string) {
  useEffect(() => {
    if (typeof window === 'undefined' || prefersReducedMotion()) {
      return;
    }

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.5,
      infinite: false,
      anchors: true,
      autoRaf: false,
      prevent: (node) => {
        if (!node || !(node instanceof HTMLElement)) return false;
        if (node.hasAttribute('data-lenis-prevent')) return true;
        if (node.getAttribute('aria-modal') === 'true' || node.getAttribute('role') === 'dialog') {
          return true;
        }
        const style = window.getComputedStyle(node);
        const overflowY = style.overflowY;
        const canScrollY =
          (overflowY === 'auto' || overflowY === 'scroll') &&
          node.scrollHeight > node.clientHeight + 2;
        return canScrollY;
      },
    });

    activeLenis = lenis;

    // Sync Lenis scroll state with GSAP ScrollTrigger
    lenis.on('scroll', ScrollTrigger.update);

    const onGsapTick = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(onGsapTick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(onGsapTick);
      lenis.destroy();
      if (activeLenis === lenis) {
        activeLenis = null;
      }
    };
  }, []);

  // Re-measure scrollable document height whenever active section changes
  useEffect(() => {
    if (!activeLenis) return;
    const rafId = window.requestAnimationFrame(() => {
      activeLenis?.resize();
      ScrollTrigger.refresh();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [routeKey]);
}
