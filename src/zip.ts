/**
 * Маленький ZIP без сжатия. Пишет и читает файлы по одному,
 * поэтому резервная копия не занимает всю память телефона.
 */
export type Sink = { write(b: Uint8Array): Promise<void> };
export type Source = { size: number; read(offset: number, length: number): Promise<Uint8Array> };
export type Entry = { name: string; offset: number; size: number };

const TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(b: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const enc = (s: string) => new TextEncoder().encode(s);
const dec = (b: Uint8Array) => new TextDecoder().decode(b);

function header(size: number, fill: (v: DataView) => void) {
  const b = new Uint8Array(size);
  fill(new DataView(b.buffer));
  return b;
}

export class ZipWriter {
  private at = 0;
  private list: { name: Uint8Array; crc: number; size: number; at: number }[] = [];
  private time: number;
  private date: number;

  constructor(private sink: Sink, now = new Date()) {
    this.time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    this.date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  }

  private async put(b: Uint8Array) {
    if (!b.length) return;
    await this.sink.write(b);
    this.at += b.length;
  }

  async add(path: string, data: Uint8Array) {
    const name = enc(path);
    const e = { name, crc: crc32(data), size: data.length, at: this.at };
    await this.put(header(30, (v) => {
      v.setUint32(0, 0x04034b50, true);
      v.setUint16(4, 20, true);
      v.setUint16(6, 0x0800, true); // имена в UTF-8
      v.setUint16(10, this.time, true);
      v.setUint16(12, this.date, true);
      v.setUint32(14, e.crc, true);
      v.setUint32(18, e.size, true);
      v.setUint32(22, e.size, true);
      v.setUint16(26, name.length, true);
    }));
    await this.put(name);
    await this.put(data);
    if (this.at > 0xfffffff0) throw new Error('too_big');
    this.list.push(e);
  }

  async end() {
    const start = this.at;
    for (const e of this.list) {
      await this.put(header(46, (v) => {
        v.setUint32(0, 0x02014b50, true);
        v.setUint16(4, 20, true);
        v.setUint16(6, 20, true);
        v.setUint16(8, 0x0800, true);
        v.setUint16(12, this.time, true);
        v.setUint16(14, this.date, true);
        v.setUint32(16, e.crc, true);
        v.setUint32(20, e.size, true);
        v.setUint32(24, e.size, true);
        v.setUint16(28, e.name.length, true);
        v.setUint32(42, e.at, true);
      }));
      await this.put(e.name);
    }
    const size = this.at - start;
    await this.put(header(22, (v) => {
      v.setUint32(0, 0x06054b50, true);
      v.setUint16(8, this.list.length, true);
      v.setUint16(10, this.list.length, true);
      v.setUint32(12, size, true);
      v.setUint32(16, start, true);
    }));
  }
}

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

export async function readZip(src: Source): Promise<Map<string, Entry>> {
  const tailSize = Math.min(src.size, 65557);
  const tail = await src.read(src.size - tailSize, tailSize);
  const tv = view(tail);
  let p = tail.length - 22;
  while (p >= 0 && tv.getUint32(p, true) !== 0x06054b50) p--;
  if (p < 0) throw new Error('not_zip');
  const dir = await src.read(tv.getUint32(p + 16, true), tv.getUint32(p + 12, true));
  const v = view(dir);
  const out = new Map<string, Entry>();
  for (let i = 0; i + 46 <= dir.length && v.getUint32(i, true) === 0x02014b50; ) {
    const n = v.getUint16(i + 28, true);
    const name = dec(dir.subarray(i + 46, i + 46 + n));
    // Копию, которую пересжали на компьютере, прочитать нельзя
    if (v.getUint16(i + 10, true) !== 0) throw new Error('compressed');
    out.set(name, { name, offset: v.getUint32(i + 42, true), size: v.getUint32(i + 24, true) });
    i += 46 + n + v.getUint16(i + 30, true) + v.getUint16(i + 32, true);
  }
  return out;
}

export async function readEntry(src: Source, e: Entry) {
  const h = view(await src.read(e.offset, 30));
  return src.read(e.offset + 30 + h.getUint16(26, true) + h.getUint16(28, true), e.size);
}
