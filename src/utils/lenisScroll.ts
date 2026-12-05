import { useEffect } from 'react';
import Lenis from 'lenis';
import { gsap, prefersReducedMotion, ScrollTrigger } from './gsapMotion';

let activeLenis: Lenis | null = null;

export function getLenis(): Lenis | null {
  return activeLenis;
}

export function pauseLenis() {
  activeLenis?.stop();
}

export function resumeLenis() {
  activeLenis?.start();
}

/**
 * Forces Lenis & GSAP ScrollTrigger to re-measure full document height
 * immediately after dynamic sections expand or reveal.
 */
export function refreshLenis() {
  if (!activeLenis) return;
  window.requestAnimationFrame(() => {
    activeLenis?.resize();
    ScrollTrigger.refresh();
  });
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
    activeLenis.resize();
    activeLenis.scrollTo(target, {
      immediate: options?.immediate ?? false,
      duration: options?.duration ?? 1.05,
      offset: options?.offset ?? 0,
      easing: (t: number) => 1 - Math.pow(1 - t, 4),
    });
  } else if (typeof target === 'number') {
    window.scrollTo({ top: target, behavior: options?.immediate ? 'auto' : 'smooth' });
  }
}

/**
 * Mounts Darkroom Engineering's Lenis ultra-fluid inertial smooth-scroll engine globally,
 * tuned with low-lerp continuous momentum, smooth nested scroller adoption,
 * ResizeObserver height tracking on root + body, and frame-for-frame GSAP ScrollTrigger sync.
 */
export function useLenisSmoothScroll(routeKey?: string) {
  useEffect(() => {
    if (typeof window === 'undefined' || prefersReducedMotion()) {
      return;
    }

    const lenis = new Lenis({
      lerp: 0.055,
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: true,
      wheelMultiplier: 0.9,
      syncTouch: true,
      syncTouchLerp: 0.06,
      touchMultiplier: 1.35,
      touchInertiaExponent: 1.85,
      infinite: false,
      anchors: true,
      autoResize: true,
      allowNestedScroll: 'smooth',
      stopInertiaOnNavigate: true,
      respectReducedMotion: true,
      autoRaf: false,
      prevent: (node) => {
        if (!node || !(node instanceof HTMLElement)) return false;
        if (node.hasAttribute('data-lenis-prevent')) return true;
        const tag = node.tagName;
        if (tag === 'CANVAS' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
        if (tag === 'INPUT' && (node as HTMLInputElement).type === 'range') return true;
        return false;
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

    // Keep Lenis & ScrollTrigger seamlessly synced when dynamic sections expand or collapse
    let resizeRaf = 0;
    const scheduleResize = () => {
      if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
      resizeRaf = window.requestAnimationFrame(() => {
        lenis.resize();
        ScrollTrigger.refresh();
        resizeRaf = 0;
      });
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleResize) : null;

    if (resizeObserver) {
      if (document.body) resizeObserver.observe(document.body);
      const rootEl = document.getElementById('root');
      if (rootEl) resizeObserver.observe(rootEl);
    }

    const mutationObserver =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(scheduleResize)
        : null;

    if (mutationObserver) {
      const rootEl = document.getElementById('root') ?? document.body;
      if (rootEl) {
        mutationObserver.observe(rootEl, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
      }
    }

    return () => {
      if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      gsap.ticker.remove(onGsapTick);
      lenis.destroy();
      if (activeLenis === lenis) {
        activeLenis = null;
      }
    };
  }, []);

  // Re-measure scrollable document height whenever active section or view changes
  useEffect(() => {
    if (!activeLenis) return;
    const rafId = window.requestAnimationFrame(() => {
      activeLenis?.resize();
      ScrollTrigger.refresh();
    });
    const t1 = window.setTimeout(() => {
      activeLenis?.resize();
      ScrollTrigger.refresh();
    }, 350);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
    };
  }, [routeKey]);
}
