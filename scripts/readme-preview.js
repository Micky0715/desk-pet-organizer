'use strict';
// Offline visual QA. The hosted GitHub sanitizer and site chrome are not reproduced.
const {app,BrowserWindow,session,nativeTheme}=require('electron');
const {pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {parse,pages,previewDir,key}=require('./check-docs');
const root=path.resolve(__dirname,'..');
const cmark=process.argv.includes('--cmark');
app.disableHardwareAcceleration();
if(process.platform==='win32')app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.on('window-all-closed',()=>{}); // render a sequence of independent windows
app.commandLine.appendSwitch('force-device-scale-factor','1');
app.setPath('userData',fs.mkdtempSync(path.join(app.getPath('temp'),'TidyPet-docs-')));
fs.mkdirSync(previewDir,{recursive:true});
function render(file) {
  const parsed=parse(file);
  const source=fs.readFileSync(path.join(root,file),'utf8');
  const html=cmark?execFileSync('python',['-c',[
    'import sys',
    'from cmarkgfm import github_flavored_markdown_to_html as gfm',
    'from cmarkgfm.cmark import Options',
    'print(gfm(sys.stdin.read(), options=Options.CMARK_OPT_UNSAFE))',
  ].join('\n')],{input:source,encoding:'utf8',windowsHide:true,env:{...process.env,PYTHONUTF8:'1',
    PYTHONPATH:path.join(root,'dist','doc-tools')}}):parsed.html;
  let cached=0;
  const body=html.replace(/<img [^>]+src="https:\/\/img\.shields\.io\/[^"]+"[^>]*>/g,tag=>{
    const url=tag.match(/src="([^"]+)"/)[1], file=path.join(previewDir,key(url));
    if(!fs.existsSync(file))return '['+tag.match(/alt="([^"]+)"/)[1]+']';
    cached++;
    return tag.replace(url,'data:image/svg+xml;base64,'+fs.readFileSync(file).toString('base64'));
  });
  const check=body.match(/<(?:script|iframe|object|img[^>]+src="https:)/i);
  assert.ok(!check,'Remote image or active content');
  const css=fs.readFileSync(require.resolve('github-markdown-css/github-markdown.css'),'utf8');
  const base=pathToFileURL(root+path.sep).href;
  const result=path.join(previewDir,file+'.html');
  const document=`<!doctype html><html><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: file:">
    <base href="${base}"><style>${css}
    body{margin:0;background:white;}@media(prefers-color-scheme:dark){body{background:#0d1117}}
    article.markdown-body{box-sizing:border-box;max-width:1012px;padding:32px;margin:auto}
    @media(max-width:600px){article.markdown-body{padding:16px}}
    </style></head><body><article class="markdown-body">${body}</article></body></html>`;
  fs.writeFileSync(result,document);
  return {result,cached};
}
// decode() can resolve before a hidden Chromium window has committed the
// animated image. Require varied pixels inside the preview, in both themes.
async function captureRenderedPage(win,rect) {
  for (let attempt=0;attempt<40;attempt++){
    const picture=await win.webContents.capturePage(undefined,{stayHidden:true});
    const {width,height}=picture.getSize();
    const pixels=picture.toBitmap();
    const shades=new Set();
    for (let y=rect.previewTop+4;y<Math.min(height,rect.previewBottom-4);y+=6) {
      for (let x=rect.previewLeft+4;x<Math.min(width,rect.previewLeft+rect.previewWidth-4);x+=6) {
        shades.add(pixels.readUInt32LE((width*y+x)*4) & 0x00f0f0f0);
      }
    }
    if (shades.size>=20) return {picture,shades:shades.size};
    await new Promise(resolve=>setTimeout(resolve,75));
  }
  throw Error('No rendered demo in the README capture');
}
async function preview(){
  session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_d,done)=>done({cancel:true}));
  const stats=[];
  for(const page of pages){
    const {result,cached}=render(page);
    for(const [width,height,theme] of [[1012,920,'light'],[375,812,'light'],[1012,920,'dark'],[375,812,'dark']]){
      nativeTheme.themeSource=theme;
      const win=new BrowserWindow({show:false,width,height,frame:false,useContentSize:true,webPreferences:{
        sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false
      }});
      await win.loadFile(result);
      const state=await win.webContents.executeJavaScript(`(async()=>{
        await document.fonts.ready;
        await Promise.all([...document.images].map(i=>i.decode()));
        const main=document.querySelector('article');
        const rect=document.querySelector('img[src$="hero-draw.gif"]').getBoundingClientRect();
        const bad=[...main.querySelectorAll('img,table,h1,h2,pre,a,p,li')].filter(e=>e.getBoundingClientRect().right>innerWidth+1||e.scrollWidth>e.clientWidth+2&&e.clientWidth).map(e=>e.tagName);
        const brokenLinks=[...main.querySelectorAll('a[href^="#"],a[href="README.zh-CN.md"],a[href="README.md"],a[href$="demo.mp4"],a[href*="releases/download/"][href$=".exe"]')].filter(a=>a.getClientRects().length>1).map(a=>a.textContent);
        const menu=main.querySelector('a[href^="#"]').closest('p');
        const top=menu.querySelector('a[href$="demo.mp4"]').getBoundingClientRect().top;
        for (const link of menu.querySelectorAll('a[href^="#"],a[href^="README"]')) {
          if (Math.abs(link.getBoundingClientRect().top-top)>3) brokenLinks.push(link.textContent);
        }
        const style=getComputedStyle(main); const column=main.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
        return {brokenLinks,width:innerWidth,column,links:main.querySelectorAll('a').length,images:document.images.length,overflow:bad,hero:main.querySelector('img[src$="hero-draw.gif"]').naturalWidth,previewWidth:Math.round(rect.width),previewTop:Math.round(rect.top),previewLeft:Math.round(rect.left),previewBottom:Math.floor(rect.bottom),font:getComputedStyle(main).fontSize};
      })()`);
      const name=page.slice(0,-3)+'-'+width+'-'+theme;
      const {picture,shades}=await captureRenderedPage(win,state);
      fs.writeFileSync(path.join(previewDir,(cmark?'cmark-':'')+name+'.png'),picture.toPNG());
      win.destroy();
      const entry={name,cached,shades,...state};
      stats.push(entry);
      assert.equal(state.width,width);
      assert.equal(state.hero,960);
      assert.equal(state.images,12+cached);
      assert.equal(state.images,(parse(page).html.match(/<img\s/gi)||[]).length);
      assert.equal(state.links,(parse(page).html.match(/<a\s/gi)||[]).length);
      assert.deepEqual(state.overflow,[],JSON.stringify(entry));
      assert.deepEqual(state.brokenLinks,[],JSON.stringify(entry));
      assert.ok(state.previewTop<height*0.7,JSON.stringify(entry));
      assert.equal(state.previewWidth,Math.min(state.column,960));
      console.log(name,'links',state.links,'cached badges',cached,'demo width',state.previewWidth,'top',state.previewTop);
    }
  }
  fs.writeFileSync(path.join(previewDir,cmark?'cmark.json':'marked.json'),JSON.stringify(stats,null,2));
}
setTimeout(()=>{console.error('README render exceeded three minutes');app.exit(2);},180000).unref();
app.whenReady().then(preview).then(()=>app.exit(0),e=>{console.error(e);app.exit(1);});
