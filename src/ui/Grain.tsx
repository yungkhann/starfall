import { useMemo } from 'react';

function noiseTile(size = 192): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random();
    const light = v > 0.5;
    img.data[i] = light ? 242 : 0;
    img.data[i + 1] = light ? 235 : 0;
    img.data[i + 2] = light ? 221 : 0;
    img.data[i + 3] = Math.floor(Math.abs(v - 0.5) * 2 * 120);
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

/** Film grain over everything. One tile, moved by transform only. */
export function Grain() {
  const url = useMemo(() => noiseTile(), []);
  return <div className="grain" aria-hidden="true" style={{ backgroundImage: `url(${url})` }} />;
}
