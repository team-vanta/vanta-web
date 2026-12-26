/** 기기에서 '동작 줄이기'를 켰는지 */
export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
