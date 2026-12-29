'use strict';
// This mouse-transparent renderer has no general command bridge.
const {ipcRenderer,contextBridge}=require('electron');
contextBridge.exposeInMainWorld('trip',{
  init:fn=>{ipcRenderer.once('trip:init',(_e,data)=>fn(data));},
  prime:fn=>{ipcRenderer.once('trip:prime',(_e,id)=>fn(id));},
  go:fn=>{ipcRenderer.once('trip:go',(_e,id)=>fn(id));},
  adjust:fn=>{ipcRenderer.on('trip:adjust',(_e,data)=>fn(data));},
  ready:(id,primed=false)=>ipcRenderer.send('trip:ready',id,primed),
  stop:(id,timing)=>ipcRenderer.send('trip:stop',id,timing)
});
