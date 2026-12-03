'use strict';
// Mendeteksi browser terpasang di Windows lewat registry (StartMenuInternet)
// dan menandai browser default (UserChoice untuk https).

const { execFile } = require('child_process');
const fs = require('fs');

const BASES = [
  'HKLM\\SOFTWARE\\Clients\\StartMenuInternet',
  'HKLM\\SOFTWARE\\WOW6432Node\\Clients\\StartMenuInternet',
  'HKCU\\SOFTWARE\\Clients\\StartMenuInternet',
];

function reg(args) {
  return new Promise((resolve) => {
    execFile('reg', ['query', ...args], { windowsHide: true, timeout: 8000, maxBuffer: 1 << 20 }, (err, stdout) => {
      resolve(err ? '' : String(stdout || ''));
    });
  });
}

// Mengambil nilai string pertama dari keluaran `reg query`.
function parseRegValue(output) {
  const m = /REG_(?:EXPAND_)?SZ[ \t]+(.*?)\s*$/m.exec(output || '');
  return m ? m[1] : '';
}

// Ambil path .exe dari string perintah registry.
function extractExe(command) {
  const c = String(command || '').trim();
  if (!c) return '';
  if (c[0] === '"') {
    const end = c.indexOf('"', 1);
    return end > 1 ? c.slice(1, end) : '';
  }
  const m = /^(.+?\.exe)(?:\s|$)/i.exec(c);
  return m ? m[1] : '';
}

function parseSubKeys(output, base) {
  const prefix = base.replace(/^HKLM/, 'HKEY_LOCAL_MACHINE').replace(/^HKCU/, 'HKEY_CURRENT_USER').toLowerCase();
  const keys = [];
  for (const line of String(output || '').split(/\r?\n/)) {
    const l = line.trim();
    if (l.toLowerCase().startsWith(prefix + '\\')) keys.push(l);
  }
  return keys;
}

async function listBrowsers() {
  if (process.platform !== 'win32') return [];

  const defaultProgId = parseRegValue(
    await reg(['HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice', '/v', 'ProgId'])
  );

  const keyLists = await Promise.all(BASES.map(async (b) => parseSubKeys(await reg([b]), b)));
  const keys = keyLists.flat();

  const entries = await Promise.all(keys.map(async (key) => {
    const [nameOut, cmdOut, assocOut] = await Promise.all([
      reg([key, '/ve']),
      reg([key + '\\shell\\open\\command', '/ve']),
      reg([key + '\\Capabilities\\URLAssociations', '/v', 'https']),
    ]);
    const exe = extractExe(parseRegValue(cmdOut));
    if (!exe || !fs.existsSync(exe)) return null;
    const name = parseRegValue(nameOut) || key.split('\\').pop();
    const progId = parseRegValue(assocOut);
    return { name, exe, progId };
  }));

  const seen = new Set();
  const out = [];
  for (const e of entries) {
    if (!e) continue;
    const k = e.exe.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({
      id: String(out.length),
      name: e.name,
      exe: e.exe,
      isDefault: !!defaultProgId && e.progId === defaultProgId,
    });
  }
  return out;
}

module.exports = { listBrowsers, _internal: { parseRegValue, extractExe, parseSubKeys } };
