'use strict';
const path = require('node:path');
const {BrowserWindow} = require('electron');

// With software rendering on Windows 11, RemoveRedirectionBitmap leaves
// transparent pixels inside a rectangular input surface. Keep layered
// windows so the OS uses the actual alpha, including the empty home window
// during a trip. Set this before app readiness, preserving other switches.
function configureWindowTransparency(commandLine) {
  const key = 'disable-features';
  const flag = 'RemoveRedirectionBitmap';
  const current = commandLine.getSwitchValue(key);
  if (!current.split(',').some(name => name.trim() === flag)) {
    commandLine.appendSwitch(key, current ? current + ',' + flag : flag);
  }
}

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
module.exports = {createPetSurface, configureWindowTransparency};
