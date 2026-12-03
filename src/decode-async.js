'use strict';
// Menjalankan decoder di worker thread supaya proses utama (tray, jendela) tidak membeku.

const { Worker } = require('worker_threads');
const path = require('path');

function decodeInWorker(img, timeoutMs = 25000) {
  return new Promise((resolve) => {
    let done = false;
    const worker = new Worker(path.join(__dirname, 'decode-worker.js'), {
      workerData: { width: img.width, height: img.height, data: img.data },
    });
    const finish = (value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      worker.terminate().catch(() => {});
      resolve(value);
    };
    const timer = setTimeout(() => finish([]), timeoutMs);
    worker.once('message', (msg) => finish(Array.isArray(msg) ? msg : []));
    worker.once('error', () => finish([]));
    worker.once('exit', () => finish([]));
  });
}

module.exports = { decodeInWorker };
