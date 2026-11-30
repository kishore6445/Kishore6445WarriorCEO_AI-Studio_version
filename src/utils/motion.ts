/**
 * Centralised motion tokens (synced with src/index.css @theme) and reduced-motion helpers.
 */
export const MOTION_TOKENS = {
  durationFastMs: 150,
  durationNormalMs: 250,
  durationSlowMs: 400,
  easingExecutive: 'cubic-bezier(0.16, 1, 0.3, 1)',
} as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function getScrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth';
}
