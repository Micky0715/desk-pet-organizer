'use strict';
const {contextBridge,ipcRenderer}=require('electron');
// This isolated surface can only acknowledge the current frame request.
contextBridge.exposeInMainWorld('handoff',{
  onStep:run=>ipcRenderer.on('birth:step',(_e,r)=>run(r)),
  reply:r=>ipcRenderer.send('birth:reply',r)
});
