/**
 * Edits made in the image editor (crop, pen, highlighter) are kept inside the
 * PNG they produce, as a tEXt chunk named "marktools". It records the original
 * image and every stroke, so reopening the editor starts from the original:
 * strokes can be erased and the crop undone. Viewers ignore the chunk.
 */

export type Point = [number, number];
export type Stroke = { tool: "pen" | "marker"; color: string; width: number; points: Point[] };
export type Rect = { x: number; y: number; w: number; h: number };
export type Recipe = { v: 1; original: string; strokes: Stroke[]; crop: Rect | null };

const KEYWORD = "marktools";
const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

let crcTable: Uint32Array | null = null;
function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const b of bytes) crc = crcTable[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const isPng = (b: Uint8Array) => SIGNATURE.every((v, i) => b[i] === v);

/** The recipe stored in a PNG, if it has one. */
export function readRecipe(bytes: Uint8Array): Recipe | null {
  if (!isPng(bytes)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 8;
  while (at + 12 <= bytes.length) {
    const len = view.getUint32(at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (type === "tEXt") {
      const data = bytes.subarray(at + 8, at + 8 + len);
      const zero = data.indexOf(0);
      if (zero > 0 && String.fromCharCode(...data.subarray(0, zero)) === KEYWORD) {
        try {
          const recipe = JSON.parse(new TextDecoder("latin1").decode(data.subarray(zero + 1))) as Recipe;
          return recipe?.v === 1 && typeof recipe.original === "string" ? recipe : null;
        } catch {
          return null;
        }
      }
    }
    if (type === "IEND") break;
    at += 12 + len;
  }
  return null;
}

/** A copy of the PNG with `recipe` stored in it (just before the end chunk). */
export function writeRecipe(bytes: Uint8Array, recipe: Recipe): Uint8Array {
  if (!isPng(bytes)) return bytes;
  // tEXt is Latin-1: keep the JSON plain ASCII.
  const json = JSON.stringify(recipe).replace(/[\u0080-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
  const data = new Uint8Array(KEYWORD.length + 1 + json.length);
  for (let i = 0; i < KEYWORD.length; i++) data[i] = KEYWORD.charCodeAt(i);
  for (let i = 0; i < json.length; i++) data[KEYWORD.length + 1 + i] = json.charCodeAt(i);

  const chunk = new Uint8Array(12 + data.length);
  const cv = new DataView(chunk.buffer);
  cv.setUint32(0, data.length);
  chunk.set([116, 69, 88, 116], 4); // "tEXt"
  chunk.set(data, 8);
  cv.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));

  const iend = bytes.length - 12; // the IEND chunk is always last and 12 bytes long
  const out = new Uint8Array(bytes.length + chunk.length);
  out.set(bytes.subarray(0, iend), 0);
  out.set(chunk, iend);
  out.set(bytes.subarray(iend), iend + chunk.length);
  return out;
}
