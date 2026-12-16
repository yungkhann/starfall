/**
 * A small streaming PNG encoder. The poster is drawn in horizontal strips and each strip is
 * compressed as it arrives, so an A3 poster never needs one canvas larger than a phone allows
 * (iOS Safari caps a canvas at 16.7 million pixels; A3 at 300 dpi is 17.4 million).
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array, crc = 0xffffffff): number {
  let c = crc;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return c;
}

function chunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, (crc32(out.subarray(4, 8 + data.length)) ^ 0xffffffff) >>> 0);
  return out;
}

const SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

/** Returns `rows` rows of RGBA pixels starting at row `y0`. */
export type StripSource = (y0: number, rows: number) => Uint8ClampedArray | Promise<Uint8ClampedArray>;

export async function encodePng(width: number, height: number, strip: StripSource, opts: { dpi?: number; stripHeight?: number } = {}): Promise<Blob> {
  const stripHeight = Math.max(1, opts.stripHeight ?? 256);
  const ihdr = new Uint8Array(13);
  const iv = new DataView(ihdr.buffer);
  iv.setUint32(0, width);
  iv.setUint32(4, height);
  ihdr.set([8, 2, 0, 0, 0], 8); // 8 bits, truecolour RGB, deflate, no filter method, no interlace

  const parts: BlobPart[] = [SIGNATURE, chunk('IHDR', ihdr)];
  if (opts.dpi) {
    const ppm = Math.round(opts.dpi / 0.0254);
    const phys = new Uint8Array(9);
    const pv = new DataView(phys.buffer);
    pv.setUint32(0, ppm);
    pv.setUint32(4, ppm);
    phys[8] = 1; // the unit is the metre
    parts.push(chunk('pHYs', phys));
  }

  // compress while the strips arrive
  const zip = new CompressionStream('deflate');
  const writer = zip.writable.getWriter();
  const compressed = new Response(zip.readable).arrayBuffer();
  const rowBytes = 1 + width * 3;
  for (let y0 = 0; y0 < height; y0 += stripHeight) {
    const rows = Math.min(stripHeight, height - y0);
    const rgba = await strip(y0, rows);
    const raw = new Uint8Array(rows * rowBytes);
    for (let y = 0; y < rows; y++) {
      let o = y * rowBytes;
      raw[o++] = 0; // filter: none
      let i = y * width * 4;
      for (let x = 0; x < width; x++, i += 4) {
        raw[o++] = rgba[i];
        raw[o++] = rgba[i + 1];
        raw[o++] = rgba[i + 2];
      }
    }
    await writer.write(raw);
  }
  await writer.close();
  parts.push(chunk('IDAT', new Uint8Array(await compressed)), chunk('IEND', new Uint8Array(0)));
  return new Blob(parts, { type: 'image/png' });
}
