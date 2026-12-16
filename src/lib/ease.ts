export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Where t sits between a and b, clamped to 0..1. */
export const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const inCubic = (t: number) => t * t * t;
export const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const inOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const outExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

/** FNV-1a: a stable 32-bit hash of a string. */
export function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
