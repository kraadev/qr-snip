'use strict';
const { parentPort, workerData } = require('worker_threads');
const { decodeImage } = require('./decoder');

let result = [];
try {
  result = decodeImage({
    width: workerData.width,
    height: workerData.height,
    data: new Uint8ClampedArray(workerData.data),
  });
} catch (_) {
  result = [];
}
parentPort.postMessage(result);
