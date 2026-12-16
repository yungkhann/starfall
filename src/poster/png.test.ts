import { crc32, inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { encodePng } from './png';

type Chunk = { type: string; data: Buffer; crcOk: boolean };

function chunks(buf: Buffer): Chunk[] {
  const out: Chunk[] = [];
  for (let at = 8; at < buf.length; ) {
    const len = buf.readUInt32BE(at);
    const type = buf.subarray(at + 4, at + 8).toString('latin1');
    const data = buf.subarray(at + 8, at + 8 + len);
    const crc = buf.readUInt32BE(at + 8 + len);
    out.push({ type, data, crcOk: crc32(buf.subarray(at + 4, at + 8 + len)) === crc });
    at += 12 + len;
  }
  return out;
}

describe('encodePng', () => {
  const w = 3, h = 5;
  const rgba = new Uint8ClampedArray(w * h * 4).map((_, i) => (i * 37) % 256);

  it('writes a valid RGB PNG, strip by strip, that inflates back to the same pixels', async () => {
    const asked: number[] = [];
    const blob = await encodePng(w, h, (y0, rows) => { asked.push(y0, rows); return rgba.slice(y0 * w * 4, (y0 + rows) * w * 4); }, { stripHeight: 2 });
    expect(asked).toEqual([0, 2, 2, 2, 4, 1]);
    expect(blob.type).toBe('image/png');
    const buf = Buffer.from(await blob.arrayBuffer());
    expect([...buf.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const cs = chunks(buf);
    expect(cs.map((c) => c.type)).toEqual(['IHDR', 'IDAT', 'IEND']);
    expect(cs.every((c) => c.crcOk)).toBe(true);
    const ihdr = cs[0].data;
    expect([ihdr.readUInt32BE(0), ihdr.readUInt32BE(4), ihdr[8], ihdr[9]]).toEqual([w, h, 8, 2]);
    const raw = inflateSync(Buffer.concat(cs.filter((c) => c.type === 'IDAT').map((c) => c.data)));
    expect(raw.length).toBe(h * (1 + w * 3));
    for (let y = 0; y < h; y++) {
      expect(raw[y * (1 + w * 3)]).toBe(0);
      for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) expect(raw[y * (1 + w * 3) + 1 + x * 3 + c]).toBe(rgba[(y * w + x) * 4 + c]);
    }
  });

  it('records the print resolution when asked', async () => {
    const blob = await encodePng(w, h, (y0, rows) => rgba.slice(y0 * w * 4, (y0 + rows) * w * 4), { dpi: 300 });
    const phys = chunks(Buffer.from(await blob.arrayBuffer())).find((c) => c.type === 'pHYs')!;
    expect([phys.data.readUInt32BE(0), phys.data.readUInt32BE(4), phys.data[8]]).toEqual([11811, 11811, 1]);
  });
});
