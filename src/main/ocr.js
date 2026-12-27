'use strict';
// Local OCR with tesseract.js (WASM). Language data ships with the app,
// so nothing is downloaded and no image leaves the machine.

const fs = require('fs');
const path = require('path');

const LANGS = ['eng', 'chi_sim'];

function unpacked(p) {
  // Inside a packaged app the worker script must run from app.asar.unpacked.
  return p.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');
}

function createOcr(dataDir) {
  let workerPromise = null;
  let queue = Promise.resolve();
  let idleTimer = null;

  function prepareLangDir() {
    const dir = path.join(dataDir, 'tessdata');
    fs.mkdirSync(dir, { recursive: true });
    for (const lang of LANGS) {
      const dest = path.join(dir, `${lang}.traineddata.gz`);
      if (fs.existsSync(dest)) continue;
      const pkgDir = unpacked(path.dirname(require.resolve(`@tesseract.js-data/${lang}/package.json`)));
      fs.copyFileSync(path.join(pkgDir, '4.0.0_best_int', `${lang}.traineddata.gz`), dest);
    }
    return dir;
  }

  async function getWorker() {
    if (!workerPromise) {
      const { createWorker } = require('tesseract.js');
      const langPath = prepareLangDir();
      const cachePath = path.join(dataDir, 'tessdata-cache');
      fs.mkdirSync(cachePath, { recursive: true });
      const workerPath = unpacked(path.join(path.dirname(require.resolve('tesseract.js/package.json')), 'src', 'worker-script', 'node', 'index.js'));
      workerPromise = createWorker(LANGS, 1, {
        langPath, cachePath, gzip: true, workerPath,
        // Tesseract.js 7 rejects the job and otherwise throws again from its
        // message handler. The rejected job below resets the worker for retry.
        errorHandler: () => {},
      }).catch((err) => {
        workerPromise = null;
        throw err;
      });
    }
    return workerPromise;
  }

  function scheduleIdleShutdown() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => terminate(), 90 * 1000);
    idleTimer.unref?.();
  }

  async function terminate() {
    clearTimeout(idleTimer);
    idleTimer=null;
    const w = workerPromise;
    workerPromise = null;
    if (w) {
      try {
        await (await w).terminate();
      } catch {
        /* ignore */
      }
    }
  }

  /** @returns {Promise<{text: string, confidence: number}>} */
  function recognize(image) {
    const job = queue.then(async () => {
      clearTimeout(idleTimer);
      try {
        const worker = await getWorker();
        const { data } = await worker.recognize(image);
        return { text: data.text || '', confidence: data.confidence || 0 };
      } catch (error) {
        await terminate();
        throw error;
      } finally {
        if (workerPromise) scheduleIdleShutdown();
      }
    });
    queue = job.catch(() => {});
    return job;
  }

  return { recognize, terminate };
}

module.exports = { createOcr };
