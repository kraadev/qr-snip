'use strict';
// Klasifikasi isi QR. Hanya http/https yang pernah dibuka otomatis;
// skema lain (file:, javascript:, ms-msdt:, mailto:, dll.) hanya ditampilkan sebagai teks.

function classify(text) {
  const t = String(text == null ? '' : text).trim();
  if (!t || /[\u0000-\u001f\u007f\s]/.test(t)) return { kind: 'text' };

  let candidate = null;
  if (/^https?:\/\//i.test(t)) candidate = t;
  else if (/^www\.[^/\s]+\.[^/\s]+/i.test(t)) candidate = 'https://' + t;
  if (!candidate) return { kind: 'text' };

  try {
    const u = new URL(candidate);
    if ((u.protocol === 'http:' || u.protocol === 'https:') && u.hostname) {
      return { kind: 'url', url: u.href };
    }
  } catch (_) { /* bukan URL valid */ }
  return { kind: 'text' };
}

module.exports = { classify };
