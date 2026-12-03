'use strict';
const assert = require('assert');
const QRCode = require('qrcode');
const { decodeImage } = require('../src/decoder');
const { decodeInWorker } = require('../src/decode-async');
const { classify } = require('../src/links');
const { _internal: B } = require('../src/browsers');

// ---------- util gambar ----------
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function solid(w, h, [r, g, b]) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; }
  return { width: w, height: h, data };
}

function renderQR(text, { module = 6, quiet = 4, fg = [0, 0, 0], bg = [255, 255, 255], ecl = 'M' } = {}) {
  const qr = QRCode.create(text, { errorCorrectionLevel: ecl });
  const n = qr.modules.size;
  const size = (n + quiet * 2) * module;
  const img = solid(size, size, bg);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!qr.modules.get(r, c)) continue;
    for (let y = 0; y < module; y++) for (let x = 0; x < module; x++) {
      const i = (((r + quiet) * module + y) * size + (c + quiet) * module + x) * 4;
      img.data[i] = fg[0]; img.data[i + 1] = fg[1]; img.data[i + 2] = fg[2];
    }
  }
  return img;
}

function blit(dst, src, ox, oy) {
  for (let y = 0; y < src.height; y++) {
    dst.data.set(src.data.subarray(y * src.width * 4, (y + 1) * src.width * 4), ((y + oy) * dst.width + ox) * 4);
  }
}

function noise(img, amp, seed) {
  const r = rng(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const d = (r() - 0.5) * 2 * amp;
    img.data[i] = Math.max(0, Math.min(255, img.data[i] + d));
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + d));
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + d));
  }
  return img;
}

function clutter(w, h, seed) {
  const img = solid(w, h, [236, 240, 245]);
  const r = rng(seed);
  for (let k = 0; k < 120; k++) {
    const rw = 20 + Math.floor(r() * 300), rh = 8 + Math.floor(r() * 60);
    const x0 = Math.floor(r() * (w - rw)), y0 = Math.floor(r() * (h - rh));
    const col = [Math.floor(r() * 255), Math.floor(r() * 255), Math.floor(r() * 255)];
    for (let y = y0; y < y0 + rh; y++) for (let x = x0; x < x0 + rw; x++) {
      const i = (y * w + x) * 4; img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2];
    }
  }
  return img;
}

// ---------- runner ----------
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('  ok  -', name); }
  catch (e) { fail++; console.log('  GAGAL -', name, '\n        ', e.message); }
}
const texts = (img) => decodeImage(img).map((r) => r.text);

(async () => {
  console.log('Decoder');
  const URL1 = 'https://example.com/path?a=1&b=dua#frag';

  await test('QR standar', () => assert.deepStrictEqual(texts(renderQR(URL1)), [URL1]));
  await test('snip rapat tanpa quiet zone', () => assert.deepStrictEqual(texts(renderQR(URL1, { quiet: 0 })), [URL1]));
  await test('QR sangat kecil (2px/modul)', () => assert.deepStrictEqual(texts(renderQR(URL1, { module: 2, quiet: 1 })), [URL1]));
  await test('QR sangat besar (16px/modul)', () => assert.deepStrictEqual(texts(renderQR(URL1, { module: 16 })), [URL1]));
  await test('warna terbalik (terang di atas gelap)', () =>
    assert.deepStrictEqual(texts(renderQR(URL1, { fg: [255, 255, 255], bg: [0, 0, 0] })), [URL1]));
  await test('berwarna + noise', () =>
    assert.deepStrictEqual(texts(noise(renderQR(URL1, { module: 5, fg: [20, 40, 120], bg: [250, 245, 200] }), 30, 7)), [URL1]));
  await test('teks UTF-8 non-URL', () => {
    const t = 'Halo dunia — kopi ☕ 日本語';
    assert.deepStrictEqual(texts(renderQR(t)), [t]);
  });
  await test('dua QR dalam satu area', () => {
    const a = renderQR('https://satu.example/a', { module: 5 });
    const b = renderQR('https://dua.example/b', { module: 5 });
    const canvas = solid(a.width + b.width + 60, Math.max(a.height, b.height) + 40, [255, 255, 255]);
    blit(canvas, a, 20, 20); blit(canvas, b, a.width + 40, 20);
    assert.deepStrictEqual(texts(canvas).sort(), ['https://dua.example/b', 'https://satu.example/a']);
  });
  await test('seluruh layar 4K dengan QR kecil di tengah keramaian', () => {
    const screen = clutter(3840, 2160, 3);
    blit(screen, renderQR('https://layar.example/4k', { module: 5 }), 1500, 700);
    assert.deepStrictEqual(texts(screen), ['https://layar.example/4k']);
  });
  await test('tanpa QR -> kosong', () => assert.deepStrictEqual(texts(noise(solid(400, 300, [128, 128, 128]), 60, 5)), []));
  await test('input rusak -> kosong, tidak melempar', () => {
    assert.deepStrictEqual(decodeImage(null), []);
    assert.deepStrictEqual(decodeImage({ width: 10, height: 10, data: new Uint8ClampedArray(5) }), []);
  });
  await test('worker thread menghasilkan hasil sama', async () => {
    const r = await decodeInWorker(renderQR(URL1));
    assert.deepStrictEqual(r.map((x) => x.text), [URL1]);
  });

  console.log('Klasifikasi tautan');
  const k = (t) => classify(t).kind;
  await test('https/http -> url', () => { assert.strictEqual(k('https://a.com/x'), 'url'); assert.strictEqual(k('HTTP://a.com'), 'url'); });
  await test('spasi/newline di tepi dibuang', () => assert.strictEqual(classify('  https://a.com/x\n').url, 'https://a.com/x'));
  await test('www. -> https', () => assert.strictEqual(classify('www.contoh.co.id/hal').url, 'https://www.contoh.co.id/hal'));
  await test('skema berbahaya/lain -> text', () => {
    for (const t of ['javascript:alert(1)', 'file:///C:/Windows/System32/calc.exe', 'ms-msdt:/id x', 'mailto:a@b.c', 'tel:+62812', 'WIFI:S:x;T:WPA;P:y;;', 'data:text/html,<b>x</b>', 'ftp://a.com']) {
      assert.strictEqual(k(t), 'text', t);
    }
  });
  await test('URL dengan spasi/kontrol di tengah -> text', () => {
    assert.strictEqual(k('https://a.com/ b'), 'text');
    assert.strictEqual(k('https://a.com/\u0000x'), 'text');
    assert.strictEqual(k('https://'), 'text');
    assert.strictEqual(k(''), 'text');
  });

  console.log('Parser registry');
  await test('parseRegValue', () => {
    assert.strictEqual(B.parseRegValue('\r\nHKEY_X\\a\r\n    (Default)    REG_SZ    "C:\\Program Files\\x\\y.exe"\r\n\r\n'), '"C:\\Program Files\\x\\y.exe"');
    assert.strictEqual(B.parseRegValue('    <NO NAME>    REG_SZ    Google Chrome\r\n'), 'Google Chrome');
    assert.strictEqual(B.parseRegValue('    ProgId    REG_SZ    ChromeHTML\r\n'), 'ChromeHTML');
    assert.strictEqual(B.parseRegValue(''), '');
  });
  await test('extractExe', () => {
    assert.strictEqual(B.extractExe('"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"'), 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe');
    assert.strictEqual(B.extractExe('"C:\\a b\\firefox.exe" -osint -url "%1"'), 'C:\\a b\\firefox.exe');
    assert.strictEqual(B.extractExe('C:\\Tools\\brave.exe --flag'), 'C:\\Tools\\brave.exe');
    assert.strictEqual(B.extractExe(''), '');
  });
  await test('parseSubKeys', () => {
    const out = '\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\Clients\\StartMenuInternet\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\Clients\\StartMenuInternet\\Google Chrome\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\Clients\\StartMenuInternet\\Microsoft Edge\r\n';
    assert.deepStrictEqual(B.parseSubKeys(out, 'HKLM\\SOFTWARE\\Clients\\StartMenuInternet'), [
      'HKEY_LOCAL_MACHINE\\SOFTWARE\\Clients\\StartMenuInternet\\Google Chrome',
      'HKEY_LOCAL_MACHINE\\SOFTWARE\\Clients\\StartMenuInternet\\Microsoft Edge',
    ]);
  });

  console.log(`\n${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
