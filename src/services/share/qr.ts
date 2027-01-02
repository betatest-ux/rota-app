import { zlibSync } from 'fflate';
import makeCode from 'qrcode-generator';

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (bytes: Uint8Array) =>
  (bytes.reduce((c, byte) => crcTable[(c ^ byte) & 255]! ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>>
  0;
const number = (value: number) => [24, 16, 8, 0].map((shift) => (value >>> shift) & 255);
function chunk(name: string, data: ArrayLike<number>): number[] {
  const body = Uint8Array.from([...[...name].map((c) => c.charCodeAt(0)), ...Array.from(data)]);
  return [...number(data.length), ...body, ...number(crc(body))];
}

/** A black and white picture (PNG) of a QR code, with the empty edge that a camera needs. */
export function qrPicture(text: string, dot = 8): Uint8Array {
  const code = makeCode(0, 'L');
  code.addData(text, 'Byte');
  code.make();
  const count = code.getModuleCount();
  const size = (count + 8) * dot;
  const rows: number[] = [];
  for (let y = 0; y < size; y++) {
    rows.push(0);
    const row = Math.floor(y / dot) - 4;
    for (let x = 0; x < size; x += 8) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) {
        const column = Math.floor((x + bit) / dot) - 4;
        const inside = row >= 0 && row < count && column >= 0 && column < count;
        if (!inside || !code.isDark(row, column)) byte |= 128 >> bit;
      }
      rows.push(byte);
    }
  }
  return Uint8Array.from([
    ...[137, 80, 78, 71, 13, 10, 26, 10],
    // One bit for each pixel, in grey.
    ...chunk('IHDR', [...number(size), ...number(size), 1, 0, 0, 0, 0]),
    ...chunk('IDAT', zlibSync(Uint8Array.from(rows))),
    ...chunk('IEND', []),
  ]);
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/** For an `Image`, without writing a file. */
export function dataUri(png: Uint8Array): string {
  let out = '';
  for (let i = 0; i < png.length; i += 3) {
    const value = (png[i]! << 16) | ((png[i + 1] ?? 0) << 8) | (png[i + 2] ?? 0);
    const letters = [18, 12, 6, 0].map((shift) => LETTERS[(value >> shift) & 63]!);
    out += letters.map((letter, at) => (i + at > png.length ? '=' : letter)).join('');
  }
  return `data:image/png;base64,${out}`;
}
