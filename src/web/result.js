'use strict';
const root = document.getElementById('root');

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = text; // textContent saja: isi QR tidak pernah jadi HTML
  return e;
}

function button(label, cls, onClick) {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function footer(...btns) {
  const f = el('div', 'footer-actions');
  f.append(...btns);
  return f;
}

function copyButton(index) {
  const b = button('Salin', '', () => {
    window.qr.copyItem(index);
    b.textContent = 'Tersalin ✓';
    setTimeout(() => { b.textContent = 'Salin'; }, 1500);
  });
  return b;
}

function itemBlock(item, index, browsers, alwaysDefault) {
  const box = el('div', 'item');
  box.append(el('div', item.kind === 'url' ? 'label' : 'label text', item.kind === 'url' ? 'Tautan' : 'Teks'));
  box.append(el('div', 'text-val', item.text));

  const actions = el('div', 'actions');
  let first = null;
  if (item.kind === 'url') {
    if (browsers.length > 1 && !alwaysDefault) {
      browsers.forEach((b, i) => {
        const label = `Buka di ${b.name}${b.isDefault ? ' (default)' : ''}`;
        const btn = button(label, i === 0 ? 'primary' : '', () => window.qr.openItem(index, b.id));
        if (i === 0) first = btn;
        actions.append(btn);
      });
    } else {
      first = button('Buka di browser', 'primary', () => window.qr.openItem(index, null));
      actions.append(first);
    }
  }
  actions.append(copyButton(index));
  box.append(actions);
  return { box, first };
}

function render(p) {
  root.replaceChildren();
  let focusTarget = null;

  if (p.state === 'scanning') {
    const c = el('div', 'center');
    c.append(el('div', 'spinner'), el('p', 'msg', 'Memindai…'));
    root.append(c);
  } else if (p.state === 'none') {
    const c = el('div', 'center');
    c.append(
      el('h2', null, 'QR tidak terdeteksi'),
      el('p', 'msg', 'Pilih area yang mencakup seluruh QR beserta tepinya, dan pastikan tidak terpotong atau buram.'),
    );
    const again = button('Pindai lagi', 'primary', () => window.qr.retry());
    root.append(c, footer(again, button('Tutup', '', () => window.qr.closeResult())));
    focusTarget = again;
  } else if (p.state === 'error') {
    const c = el('div', 'center');
    c.append(el('h2', null, 'Terjadi masalah'), el('p', 'msg', p.message || 'Coba lagi.'));
    const again = button('Coba lagi', 'primary', () => window.qr.retry());
    root.append(c, footer(again, button('Tutup', '', () => window.qr.closeResult())));
    focusTarget = again;
  } else {
    const items = p.items || [];
    const browsers = p.browsers || [];
    if (items.length > 1) root.append(el('h2', null, `${items.length} QR ditemukan`));
    items.forEach((it, i) => {
      const { box, first } = itemBlock(it, i, browsers, !!p.alwaysDefault);
      root.append(box);
      if (!focusTarget && first) focusTarget = first;
    });
    root.append(footer(button('Pindai lagi', '', () => window.qr.retry()), button('Tutup', '', () => window.qr.closeResult())));
  }

  if (focusTarget) focusTarget.focus();
  requestAnimationFrame(() => window.qr.resize(Math.ceil(document.documentElement.getBoundingClientRect().height)));
}

window.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') window.qr.closeResult(); });
window.qr.onResult(render);
