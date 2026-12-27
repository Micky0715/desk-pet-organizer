'use strict';
// This mouse-transparent renderer has no general command bridge.
const {ipcRenderer,contextBridge}=require('electron');
contextBridge.exposeInMainWorld('trip',{
  init:fn=>{ipcRenderer.once('trip:init',(_e,data)=>fn(data));},
  go:fn=>{ipcRenderer.once('trip:go',(_e,id)=>fn(id));},
  adjust:fn=>{ipcRenderer.on('trip:adjust',(_e,data)=>fn(data));},
  ready:id=>ipcRenderer.send('trip:ready',id),
  stop:id=>ipcRenderer.send('trip:stop',id)
});
