'use strict';
const path = require('node:path');
const {BrowserWindow} = require('electron');

// Keep the normal transparent surface separate from positioning and gestures.
// The benchmark can substitute an offscreen compositor without showing a window.
function createPetSurface(bounds, create = options => new BrowserWindow(options)) {
  return create({
    ...bounds,
    frame: false,
    minWidth: 1,
    minHeight: 1,
    transparent: true,
    // Only an explicit request to open the panel should take keyboard focus.
    // A non-activating layered window still receives mouse capture on Windows.
    ...(process.platform === 'win32' ? { focusable: false } : {}),
    resizable: false,
    maximizable: false,
    minimizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    show: false,
    backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
}
module.exports = {createPetSurface};
