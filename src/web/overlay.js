'use strict';
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const hint = document.getElementById('hint');

let bmp = null;      // tangkapan layar asli (piksel fisik)
let offCtx = null;   // salinan untuk getImageData
let anchor = null;   // titik awal seret (piksel gambar)
let sel = null;      // { x0, y0, x1, y1 }
let dragging = false;
let sent = false;
let raf = 0;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function toImg(ev) {
  return {
    x: clamp((ev.clientX * bmp.width) / window.innerWidth, 0, bmp.width),
    y: clamp((ev.clientY * bmp.height) / window.innerHeight, 0, bmp.height),
  };
}

function rect() {
  if (!sel) return null;
  const x = Math.round(Math.min(sel.x0, sel.x1));
  const y = Math.round(Math.min(sel.y0, sel.y1));
  return { x, y, w: Math.round(Math.abs(sel.x1 - sel.x0)), h: Math.round(Math.abs(sel.y1 - sel.y0)) };
}

function draw() {
  if (!bmp) return;
  ctx.drawImage(bmp, 0, 0);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const r = rect();
  if (!r || r.w < 1 || r.h < 1) return;

  ctx.drawImage(bmp, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
  const k = bmp.width / window.innerWidth; // piksel gambar per piksel CSS
  ctx.lineWidth = Math.max(1, 2 * k);
  ctx.strokeStyle = '#22c55e';
  ctx.strokeRect(r.x + ctx.lineWidth / 2, r.y + ctx.lineWidth / 2, r.w - ctx.lineWidth, r.h - ctx.lineWidth);

  const label = `${r.w} × ${r.h}`;
  ctx.font = `${Math.round(12 * k)}px "Segoe UI", system-ui, sans-serif`;
  const padX = 7 * k, boxH = 20 * k, tw = ctx.measureText(label).width;
  const ly = r.y - boxH - 4 * k >= 0 ? r.y - boxH - 4 * k : r.y + 4 * k;
  ctx.fillStyle = 'rgba(11,18,32,0.92)';
  ctx.fillRect(r.x, ly, tw + padX * 2, boxH);
  ctx.fillStyle = '#e6edf7';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, r.x + padX, ly + boxH / 2);
}

function schedule() {
  if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); });
}

function finish(x, y, w, h) {
  if (sent) return;
  sent = true;
  const img = offCtx.getImageData(x, y, w, h);
  window.qr.snipDone({ width: w, height: h, data: img.data });
}

function cancel() {
  if (sent) return;
  sent = true;
  window.qr.snipCancel();
}

window.addEventListener('mousedown', (ev) => {
  if (!bmp) return;
  if (ev.button === 2) { cancel(); return; }
  if (ev.button !== 0) return;
  dragging = true;
  anchor = toImg(ev);
  sel = { x0: anchor.x, y0: anchor.y, x1: anchor.x, y1: anchor.y };
  hint.classList.add('hidden');
  schedule();
});

window.addEventListener('mousemove', (ev) => {
  if (!dragging) return;
  const p = toImg(ev);
  sel.x1 = p.x; sel.y1 = p.y;
  schedule();
});

window.addEventListener('mouseup', (ev) => {
  if (!dragging || ev.button !== 0) return;
  dragging = false;
  const p = toImg(ev);
  sel.x1 = p.x; sel.y1 = p.y;
  const r = rect();
  if (r.w < 8 || r.h < 8) { sel = null; hint.classList.remove('hidden'); schedule(); return; }
  finish(clamp(r.x, 0, bmp.width - 1), clamp(r.y, 0, bmp.height - 1),
    Math.min(r.w, bmp.width - r.x), Math.min(r.h, bmp.height - r.y));
});

window.addEventListener('dblclick', () => { if (bmp) finish(0, 0, bmp.width, bmp.height); });
window.addEventListener('contextmenu', (ev) => { ev.preventDefault(); cancel(); });
window.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') cancel();
  else if (ev.key === 'Enter' && bmp) finish(0, 0, bmp.width, bmp.height);
});

window.qr.onOverlayInit(async ({ png }) => {
  bmp = await createImageBitmap(new Blob([png], { type: 'image/png' }));
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const off = document.createElement('canvas');
  off.width = bmp.width;
  off.height = bmp.height;
  offCtx = off.getContext('2d', { willReadFrequently: true });
  offCtx.drawImage(bmp, 0, 0);
  draw();
  window.qr.overlayReady();
});
