'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const INVOKE = /^(app|organize|workspace|scan|setup|settings|rules|pending|history|sample|shell|dialog|panel|creator|pet):[a-zA-Z]+$/;
const SEND = new Set(['birth:reply','trip:stop','pet:dragStart', 'pet:dragMove', 'pet:dragEnd', 'pet:click', 'pet:menu']);
const LISTEN = new Set(['birth:step','pet:covered','pet:trip','pet:traveling','pet:gesture','creator:decoded','pet:status', 'pet:image', 'data:changed', 'panel:goto', 'scan:progress']);

contextBridge.exposeInMainWorld('api', {
  invoke(channel, arg) {
    if (!INVOKE.test(channel)) throw new Error(`blocked channel ${channel}`);
    return ipcRenderer.invoke(channel, arg);
  },
  send(channel, arg) {
    if (!SEND.has(channel)) throw new Error(`blocked channel ${channel}`);
    ipcRenderer.send(channel, arg);
  },
  on(channel, cb) {
    if (!LISTEN.has(channel)) throw new Error(`blocked channel ${channel}`);
    const fn = (_e, payload) => cb(payload);
    ipcRenderer.on(channel, fn);
    return () => ipcRenderer.removeListener(channel, fn);
  },
});
