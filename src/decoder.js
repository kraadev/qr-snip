'use strict';
// Decoder QR berbasis jsQR dengan beberapa strategi cadangan:
//  - padding quiet-zone (putih/hitam) untuk hasil snip yang terlalu rapat
//  - skala turun/naik untuk QR yang sangat kecil atau sangat besar
//  - inversi warna (ditangani jsQR lewat attemptBoth)
//  - dukungan beberapa QR dalam satu area (area QR yang sudah ketemu "dihapus")

const jsQR = require('jsqr');

const LARGE_PIXELS = 2_500_000;
const MAX_CODES = 8;

function pad(img, p, shade) {
  const w = img.width + 2 * p;
  const h = img.height + 2 * p;
  const out = new Uint8ClampedArray(w * h * 4);
  out.fill(shade === 'black' ? 0 : 255);
  for (let i = 3; i < out.length; i += 4) out[i] = 255;
  for (let y = 0; y < img.height; y++) {
    const src = y * img.width * 4;
    out.set(img.data.subarray(src, src + img.width * 4), ((y + p) * w + p) * 4);
  }
  return { width: w, height: h, data: out };
}

function scale(img, f) {
  const w = Math.max(1, Math.round(img.width * f));
  const h = Math.max(1, Math.round(img.height * f));
  const out = new Uint8ClampedArray(w * h * 4);
  const sw = img.width;
  const sh = img.height;
  const src = img.data;

  if (f < 1) {
    // rata-rata kotak (area average) supaya modul QR tidak rusak saat diperkecil
    const xr = sw / w;
    const yr = sh / h;
    for (let y = 0; y < h; y++) {
      const y0 = Math.floor(y * yr);
      const y1 = Math.max(y0 + 1, Math.min(sh, Math.floor((y + 1) * yr)));
      for (let x = 0; x < w; x++) {
        const x0 = Math.floor(x * xr);
        const x1 = Math.max(x0 + 1, Math.min(sw, Math.floor((x + 1) * xr)));
        let r = 0, g = 0, b = 0, n = 0;
        for (let yy = y0; yy < y1; yy++) {
          let i = (yy * sw + x0) * 4;
          for (let xx = x0; xx < x1; xx++, i += 4) {
            r += src[i]; g += src[i + 1]; b += src[i + 2]; n++;
          }
        }
        const o = (y * w + x) * 4;
        out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 255;
      }
    }
  } else {
    // bilinear untuk memperbesar
    for (let y = 0; y < h; y++) {
      let fy = (y + 0.5) / f - 0.5;
      if (fy < 0) fy = 0;
      const y0 = Math.min(sh - 1, Math.floor(fy));
      const y1 = Math.min(sh - 1, y0 + 1);
      const ty = fy - y0;
      for (let x = 0; x < w; x++) {
        let fx = (x + 0.5) / f - 0.5;
        if (fx < 0) fx = 0;
        const x0 = Math.min(sw - 1, Math.floor(fx));
        const x1 = Math.min(sw - 1, x0 + 1);
        const tx = fx - x0;
        const i00 = (y0 * sw + x0) * 4, i10 = (y0 * sw + x1) * 4;
        const i01 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4;
        const o = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) {
          const top = src[i00 + c] * (1 - tx) + src[i10 + c] * tx;
          const bot = src[i01 + c] * (1 - tx) + src[i11 + c] * tx;
          out[o + c] = top * (1 - ty) + bot * ty;
        }
        out[o + 3] = 255;
      }
    }
  }
  return { width: w, height: h, data: out };
}

function bytesToText(bin) {
  try {
    return new TextDecoder('utf-8').decode(Uint8Array.from(bin || []));
  } catch (_) {
    return '';
  }
}

function maskRegion(img, loc) {
  const xs = [loc.topLeftCorner.x, loc.topRightCorner.x, loc.bottomRightCorner.x, loc.bottomLeftCorner.x];
  const ys = [loc.topLeftCorner.y, loc.topRightCorner.y, loc.bottomRightCorner.y, loc.bottomLeftCorner.y];
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const m = Math.max(maxX - minX, maxY - minY) * 0.08 + 2;
  const x0 = Math.max(0, Math.floor(minX - m));
  const x1 = Math.min(img.width, Math.ceil(maxX + m));
  const y0 = Math.max(0, Math.floor(minY - m));
  const y1 = Math.min(img.height, Math.ceil(maxY + m));
  for (let y = y0; y < y1; y++) {
    let i = (y * img.width + x0) * 4;
    for (let x = x0; x < x1; x++, i += 4) {
      img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255; img.data[i + 3] = 255;
    }
  }
}

// Mencari semua QR pada satu gambar: tiap QR yang ketemu dihapus, lalu cari lagi.
function decodeAll(img) {
  const found = [];
  let work = img;
  for (let n = 0; n < MAX_CODES; n++) {
    const r = jsQR(work.data, work.width, work.height, { inversionAttempts: 'attemptBoth' });
    if (!r) break;
    if (work === img) {
      work = { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
    }
    const text = r.data !== '' ? r.data : bytesToText(r.binaryData);
    if (text) found.push({ text });
    maskRegion(work, r.location);
  }
  return found;
}

function variantsFor(img) {
  const px = img.width * img.height;
  if (px > LARGE_PIXELS) {
    // area besar (mis. seluruh layar): hindari varian mahal
    return [() => img, () => scale(img, 0.5), () => scale(img, 0.25)];
  }
  const p = Math.max(16, Math.round(Math.min(img.width, img.height) * 0.12));
  const list = [
    () => img,
    () => pad(img, p, 'white'),
    () => pad(img, p, 'black'),
  ];
  if (Math.min(img.width, img.height) >= 200) list.push(() => pad(scale(img, 0.5), Math.round(p / 2), 'white'));
  if (px * 4 <= LARGE_PIXELS) list.push(() => pad(scale(img, 2), p * 2, 'white'));
  if (px * 9 <= LARGE_PIXELS) list.push(() => pad(scale(img, 3), p * 3, 'white'));
  return list;
}

// img: { data: Uint8ClampedArray (RGBA), width, height } -> [{ text }]
function decodeImage(img) {
  if (!img || !img.width || !img.height || img.data.length !== img.width * img.height * 4) return [];
  for (const make of variantsFor(img)) {
    const found = decodeAll(make());
    if (found.length) {
      const seen = new Set();
      return found.filter((f) => (seen.has(f.text) ? false : (seen.add(f.text), true)));
    }
  }
  return [];
}

module.exports = { decodeImage, decodeAll, _internal: { pad, scale } };
