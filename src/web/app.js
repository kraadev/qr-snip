'use strict';
const $ = (id) => document.getElementById(id);

function apply(s) {
  $('alwaysDefault').checked = !!s.alwaysDefault;
  $('autoStart').checked = !!s.autoStart;
  $('hotkeyWarn').hidden = !!s.hotkeyOk;
}

$('snip').addEventListener('click', () => window.qr.startSnip());
$('alwaysDefault').addEventListener('change', (e) => window.qr.setSettings({ alwaysDefault: e.target.checked }).then(apply));
$('autoStart').addEventListener('change', (e) => window.qr.setSettings({ autoStart: e.target.checked }).then(apply));

window.qr.getSettings().then(apply);
window.qr.onSettings(apply);
