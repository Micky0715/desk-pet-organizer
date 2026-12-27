'use strict';
const {promises:fs}=require('node:fs');

function failure(code='PDF_RENDER_EXIT') {
  return Object.assign(new Error(code==='PDF_RENDER_TIMEOUT'?'扫描件渲染超时':'扫描件渲染窗口已关闭'),{code});
}

// A hung invisible page must not block every later file in the scan. Serialize
// jobs, retire the actual failed window and ignore late completion of its load.
function createPdfRenderer({createWindow,html,timeout=30000,idle=60000}) {
  let viewer=null, timer, queue=Promise.resolve(), stopped=false;
  function retire() {
    clearTimeout(timer);
    const old=viewer;
    viewer=null;
    if(old&&!old.isDestroyed())old.destroy();
  }

  async function renderPages(filePath,pages) {
    if(stopped)throw failure();
    const stat=await fs.stat(filePath);
    if(stat.size>40*1024*1024)throw new Error('扫描件过大');
    const bytes=await fs.readFile(filePath);
    if(stopped)throw failure();
    if(bytes.length>40*1024*1024)throw new Error('扫描件过大');

    clearTimeout(timer);
    const fresh=!viewer||viewer.isDestroyed();
    if(fresh) viewer=createWindow({show:false,width:800,height:600,
      webPreferences:{offscreen:false,contextIsolation:true,sandbox:true}});
    const win=viewer,contents=win.webContents;
    let deadline,exited;
    const interrupted=new Promise((_,reject)=>{
      exited=()=>reject(failure());
      win.once('closed',exited);
      contents.once('render-process-gone',exited);
      deadline=setTimeout(()=>reject(failure('PDF_RENDER_TIMEOUT')),timeout);
    });
    try {
      if(fresh)await Promise.race([win.loadFile(html),interrupted]);
      if(stopped||viewer!==win||win.isDestroyed())throw failure();
      const data=JSON.stringify(bytes.toString('base64'));
      const result=contents.executeJavaScript('window.renderPdf('+data+', '+JSON.stringify(pages)+')');
      const urls=await Promise.race([result,interrupted]);
      if(stopped||viewer!==win||win.isDestroyed())throw failure();
      const images=urls.map(url=>Buffer.from(url.split(',')[1],'base64'));
      timer=setTimeout(retire,idle);
      timer.unref?.();
      return images;
    } catch(error) {
      win.removeListener('closed',exited);
      if(viewer===win)retire();
      throw error;
    } finally {
      clearTimeout(deadline);
      win.removeListener('closed',exited);
      contents.removeListener('render-process-gone',exited);
    }
  }

  function render(filePath,pages) {
    const job=queue.then(()=>renderPages(filePath,pages));
    queue=job.catch(()=>{});
    return job;
  }

  return {render,close(){stopped=true;retire();}};
}
module.exports={createPdfRenderer};
