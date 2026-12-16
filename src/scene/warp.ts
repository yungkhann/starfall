import { clamp01, inCubic, outCubic, outExpo, span } from '../lib/ease';

/** How long a dive takes, start to landing. */
export const WARP_MS = 2400;

export type WarpFrame = {
  /** 0→1 as the camera plunges from where it was into the target planet. */
  travel: number;
  /** 0→1 as the camera bursts back out to viewing distance. */
  burst: number;
  /** Streak and zoom-blur strength. */
  blur: number;
  fov: number;
  /** Label opacity. */
  labels: number;
  slam: boolean;
  spawn: boolean;
  done: boolean;
};

/** Every part of the dive at time t (0..1). One function so camera, shaders and DOM stay in step. */
export function warpFrame(time: number): WarpFrame {
  const t = clamp01(time);
  const plunging = t < 0.62;
  const blur = plunging ? inCubic(span(t, 0.15, 0.6)) : 1 - outCubic(span(t, 0.62, 0.9));
  return {
    travel: inCubic(span(t, 0.1, 0.62)),
    burst: outExpo(span(t, 0.62, 1)),
    blur,
    fov: 48 + 32 * blur,
    labels: plunging ? 1 - span(t, 0, 0.1) : span(t, 0.8, 1),
    slam: t >= 0.5,
    spawn: t >= 0.62,
    done: t >= 1,
  };
}
