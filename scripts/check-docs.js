'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {marked} = require('marked');
const yaml = require('js-yaml');
const pkg = require('../package.json');
const root=path.resolve(__dirname,'..');
const pages=['README.md','README.zh-CN.md'];
const live='0.8.0';
const prefix='https://github.com/Micky0715/desk-pet-organizer/releases/download/v'+live+'/';
const exeFile='TidyPet-'+live+'-portable-x64.exe',zipFile='TidyPet-'+live+'-windows-x64.zip';
const releaseMedia=['TidyPet-'+live+'-demo.mp4','TidyPet-'+live+'-windows-live.mp4'];
const targets=[exeFile,zipFile,exeFile+'.sha256',zipFile+'.sha256','SHA256SUMS.txt',...releaseMedia];
const publicReport='docs/v'+live+'/release/';
const drawMedia='docs/v0.9.0/media/';
const demoURL='https://github.com/Micky0715/desk-pet-organizer/raw/refs/heads/main/'+drawMedia+'demo.mp4';
const previewFiles=['hero-draw.gif','draw-cat.gif','draw-riceball.gif','draw-monster.gif','photo-pet.gif','file-carry.gif',
  'cat.png','riceball.png','monster.png','stick.png','potato.png'];
const previewDir=path.join(root,'dist','docs-check');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const key=url=>createHash('sha256').update(url).digest('hex')+'.svg';

function parse(file) {
  const text=read(file);
  const html=marked.parse(text,{gfm:true});
  const links=[...html.matchAll(/\s(?:src|href)="([^"]+)"/gi)].map(m=>m[1].replaceAll('&amp;','&'));
  for(const link of links) {
    if (link.startsWith('https://')) continue;
    if (link.startsWith('#')) {
      const slug=decodeURIComponent(link.slice(1));
      assert.ok(text.split('\n').some(l=>l.startsWith('## ')&&l.slice(3).trim().toLowerCase().replace(/ +/g,'-')===slug),'Missing section '+slug);
      continue;
    }
    assert.ok(!/^[a-z]+:|^[/\\]/i.test(link),'Non-relative URL in '+file);
    const dest=path.resolve(root,path.dirname(file),decodeURIComponent(link.split('#')[0]));
    assert.ok(dest.startsWith(root+path.sep)&&fs.existsSync(dest),'Missing in '+file+': '+link);
    // Check spelling and case even on the Windows filesystem.
    for(let p=dest;p!==root;p=path.dirname(p)) assert.ok(fs.readdirSync(path.dirname(p)).includes(path.basename(p)),'Path case: '+link);
  }
  if (pages.includes(file)) {
    assert.ok(!/<(?:script|style|iframe|video|object)|\s(?:style|on\w+)\s*=/i.test(html));
    for (const badge of ['windows','license','release','downloads','get-windows']) {
      const src='docs/media/badges/'+badge+'.svg';
      if(badge==='get-windows')assert.ok(links.includes(src),'Missing Windows download');
      const svg=read(src);
      assert.match(svg,/<title>[^<]+<\/title>/);
      assert.ok(!/<!ENTITY|<script|on\w+\s*=|href=|foreignObject/i.test(svg),'Unsafe badge '+badge);
    }
    assert.ok(text.includes('v'+live) && text.includes('v'+pkg.version));
    for (const name of previewFiles) assert.ok(links.includes(drawMedia+name),'Missing '+name);
    assert.ok(links.includes(demoURL) && links.includes('https://github.com/Micky0715/desk-pet-organizer/issues'));
    assert.ok(links.includes('docs/v0.9.0/windows-live-validation.md'));
    assert.ok(text.indexOf(demoURL)<text.indexOf(drawMedia+'hero-draw.gif'),'Keep demo link visible');
    assert.ok(links.includes(publicReport+'final-report.md'));
    for(const asset of targets) assert.ok(links.includes(prefix+asset),'Missing '+asset);
    for(const link of links.filter(x=>x.includes('releases/download/'))) assert.ok(link.startsWith(prefix)&&targets.includes(link.slice(prefix.length)),'Wrong download '+link);
    assert.ok(text.indexOf(prefix+exeFile)<text.indexOf(drawMedia+'hero-draw.gif'),'Download must appear before the demo');
  }
  return {links,html};
}
let publicRelease;
async function releaseMetadata() {
  // The GitHub asset route may count even a two-byte range as a download.
  // Resolve both public links from one metadata request for normal link QA.
  const url='https://api.github.com/repos/Micky0715/desk-pet-organizer/releases/tags/v'+live;
  let release;
  try {
    const r=await fetch(url,{headers:{'User-Agent':'TidyPet-docs-check'},signal:AbortSignal.timeout(18000)});
    if (r.ok) release=await r.json();
  } catch { /* Fall back to the Windows client below. */ }
  if (!release) release=JSON.parse(execFileSync('curl.exe',['-q','--proto','=https','--fail','--silent','--show-error',
    '--retry','2','--retry-all-errors','--max-time','35','--user-agent','TidyPet-docs-check','--',url],
    {windowsHide:true,encoding:'utf8',timeout:115000}));
  assert.equal(release.tag_name,'v'+live);
  assert.equal(release.prerelease,false);
  assert.equal(release.draft,false);
  return release;
}
async function online(url) {
  // Read public assets only. Never post unreleased Markdown to a service.
  const target=new URL(url);
  assert.ok(['github.com','img.shields.io'].includes(target.hostname));
  const badge=target.hostname==='img.shields.io';
  const file=path.posix.basename(target.pathname);
  const exe=file.endsWith('.exe'),hash=file.endsWith('.sha256');
  const download=url.startsWith(prefix),binary=download&&(exe||file.endsWith('.zip')||file.endsWith('.mp4'));
  if (download && !process.argv.includes('--probe-artifacts')) {
    publicRelease ||= releaseMetadata();
    const release=await publicRelease;
    const asset=release.assets.find(a=>a.browser_download_url===url);
    assert.ok(asset && asset.state==='uploaded' && asset.size>(binary?1000000:64),'Missing or incomplete public release asset '+url);
    assert.equal(asset.name,file);
    const expected=JSON.parse(read(publicReport+'assets.json'))[file];
    assert.equal(asset.size,expected.bytes);
    assert.equal(asset.digest,'sha256:'+expected.sha256);
    console.log('OK (release metadata)',url);
    return;
  }
  const args=['-q','--proto','=https','--proto-redir','=https','--location','--silent','--show-error','--fail',
    '--max-redirs','6','--max-time','40','--retry','3','--retry-all-errors','--user-agent','TidyPet-docs-check',
    ...(binary?['--range','0-11','--max-filesize','512']:[]),'--',url];
  let content;
  if (!download) {
    try {
      const response=await fetch(url,{signal:AbortSignal.timeout(18000)});
      if(response.ok) content=Buffer.from(await response.arrayBuffer());
    } catch { /* Retry using the Windows client. */ }
  }
  if (!content) content=execFileSync('curl.exe',args,{windowsHide:true,maxBuffer:(url===demoURL?24:4)*1024*1024,timeout:172000});
  if (url===demoURL){
    const demo=JSON.parse(read(drawMedia+'visual-files.json'))['demo.mp4'];
    assert.equal(content.subarray(4,8).toString(),'ftyp');
    assert.equal(createHash('sha256').update(content).digest('hex'),demo.sha256);
  }
  if (exe) assert.equal(content.subarray(0,2).toString(),'MZ');
  if (binary&&file.endsWith('.zip')) assert.equal(content.subarray(0,2).toString(),'PK');
  if (binary&&file.endsWith('.mp4')) assert.equal(content.subarray(4,8).toString(),'ftyp');
  if (hash||file==='SHA256SUMS.txt') {
    const assets=JSON.parse(read(publicReport+'assets.json'));
    const names=hash?[file.slice(0,-7)]:[exeFile,zipFile];
    assert.equal(content.toString().trim(),names.map(name=>assets[name].sha256+'  '+name).join('\n'));
    assert.equal(createHash('sha256').update(content).digest('hex'),assets[file].sha256);
  }
  if (badge) {
    const title=content.toString().match(/<title>([^<]*)<\/title>/)?.[1];
    assert.ok(title&&!/unknown|inaccessible|not found|invalid|error|unavailable|rate limit/i.test(title),url);
    assert.ok(!/<!ENTITY|<script|onload=|foreignObject/i.test(content.toString()));
    fs.mkdirSync(previewDir,{recursive:true});
    fs.writeFileSync(path.join(previewDir,key(url)),content);
  }
  console.log('OK',url);
}
function verifyDrawMedia(){
  const checks=JSON.parse(read(drawMedia+'visual-files.json'));
  assert.deepEqual(Object.keys(checks).sort(),[...previewFiles,'demo.mp4'].sort());
  for (const [name,entry] of Object.entries(checks)){
    const data=fs.readFileSync(path.join(root,drawMedia,name));
    const limit=name==='demo.mp4'?24:name==='hero-draw.gif'?8:5;
    assert.ok(data.length>1000 && data.length<limit*1e6,'Recheck media size '+name);
    assert.equal(entry.bytes,data.length);
    assert.equal(entry.sha256,createHash('sha256').update(data).digest('hex'),'Recheck media '+name);
    if(name==='demo.mp4'){
      assert.equal(data.toString('ascii',4,8),'ftyp');
      assert.equal(entry.width,1920);
      assert.equal(entry.height,1080);
      assert.ok(entry.seconds>=30 && entry.seconds<=45 && entry.fps>=30);
      continue;
    }
    const gif=name.endsWith('.gif');
    if(gif){
      assert.equal(data.toString('ascii',0,6),'GIF89a');
      assert.ok(data.includes(Buffer.from('NETSCAPE2.0')),'Missing GIF loop '+name);
      if(name==='hero-draw.gif')assert.ok(entry.seconds>=6 && entry.seconds<=10);
    } else assert.equal(data.toString('ascii',1,4),'PNG');
    const w=gif?data.readUInt16LE(6):data.readUInt32BE(16),h=gif?data.readUInt16LE(8):data.readUInt32BE(20);
    assert.ok(w>=320 && w<=4096 && h>=140 && h<=2600);
    assert.equal(w,entry.width);
    assert.equal(h,entry.height);
  }
}
async function main(){
  const results=pages.map(parse);
  const assets=JSON.parse(read(publicReport+'assets.json'));
  assert.deepEqual(Object.keys(assets).sort(),[...targets].sort());
  for(const name of targets){
    assert.match(assets[name].sha256,/^[a-f0-9]{64}$/);
    assert.ok(Number.isSafeInteger(assets[name].bytes)&&assets[name].bytes>64);
  }
  const checks=JSON.parse(read(publicReport+'visual-files.json'));
  const all=results[0].links.filter(x=>x.startsWith(publicReport)&&/\.(gif|png)$/.test(x));
  for(const fixed of ['hero.gif','draw.gif','cart.gif','before-after.png','photos.png'])assert.ok(checks[fixed]);
  verifyDrawMedia();
  for(const name of [...new Set([...Object.keys(checks),...all.map(link=>link.slice(publicReport.length))])]){
    assert.match(name,/^[a-z0-9-]+\.(gif|png)$/);
    const data=fs.readFileSync(path.join(root,publicReport,name));
    const gif=name.endsWith('.gif');
    if(gif)assert.equal(data.toString('ascii',0,6),'GIF89a');
    else assert.equal(data.toString('ascii',1,4),'PNG');
    const w=gif?data.readUInt16LE(6):data.readUInt32BE(16),h=gif?data.readUInt16LE(8):data.readUInt32BE(20);
    assert.ok(w>=360&&w<=4096&&h>=140&&h<=2600);
    assert.ok(data.length>1000&&data.length<(name==='hero.gif'?8:5)*1e6);
    assert.deepEqual(checks[name],{width:w,height:h,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});
  }
  const quick=read('docs/guide/quick-start.md');
  assert.ok(quick.includes(prefix+exeFile)&&quick.includes(prefix+exeFile+'.sha256'));
  assert.doesNotMatch(quick,/releases\/download\/v0\.5\./);
  const comparable=({links})=>links.filter(x=>!pages.includes(x)).map(x=>x==='#快速开始'?'#quick-start':x).sort();
  assert.deepEqual(comparable(results[0]),comparable(results[1]),'English and Chinese link targets differ');
  for(const [i,{links}] of results.entries()) assert.ok(links.includes(pages[1-i]));
  const versions=fs.readdirSync(path.join(root,'docs'),{withFileTypes:true})
    .filter(entry=>entry.isDirectory() && /^v\d+\.\d+\.\d+$/.test(entry.name)).map(entry=>'docs/'+entry.name);
  for(const dir of ['docs/guide',...versions,'docs/v0.8.0/release','scripts/windows-lab','scripts/draw','models/experiments','eval','eval/pet-cutout','eval/pet-head','scripts/demo','.']){
    for(const file of fs.readdirSync(path.join(root,dir)).filter(s=>s.endsWith('.md'))) parse(path.join(dir,file));
  }
  for(const [name,w,h] of [['logo',512,512],['hero',1920,1080],['real-pet-comparison',1424,1060],['desktop-preview',1920,1080],['social-preview',1280,640],['paint-bucket',1560,562]]){
    const data=fs.readFileSync(path.join(root,'docs/media',name+'.png'));
    assert.equal(data.readUInt32BE(16),w);assert.equal(data.readUInt32BE(20),h);
  }
  for(const name of ['hero','photo-to-pet','draw-to-pet','pet-carrying-files','batch-organization','undo']){
    const data=fs.readFileSync(path.join(root,'docs/media',name+'.gif'));
    assert.ok(data.length>1000&&data.length<(name==='hero'?8:5)*1e6);
    assert.match(data.toString('ascii',0,6),/^GIF8[79]a$/);
  }
  const workflow=yaml.load(read('.github/workflows/ci.yml'));
  assert.equal(workflow.permissions.contents,'read');
  const steps=workflow.jobs.windows.steps;
  for(const step of steps){
    if(step.uses) assert.match(step.uses,/@[a-f\d]{40}$/);
    if(step.run?.startsWith('npm run '))assert.ok(pkg.scripts[step.run.split(' ')[2]]);
  }
  for(const command of ['npm ci','npm test','npm run build:layout','npm run eval','npm run dist','npm run dist:zip','npm run test:portable -- --both','npm run test:layout -- --packed'])
    assert.ok(steps.some(s=>s.run?.startsWith(command)));
  for(const name of ['bug_report','feature_request']){
    const f=yaml.load(read('.github/ISSUE_TEMPLATE/'+name+'.yml'));
    assert.ok(f.body.length&&f.name&&f.description);
  }
  require('./notices').generate();
  const external=[...new Set(results[0].links.filter(u=>u.startsWith('https://')))];
  console.log(pages.length+' READMEs, '+results[0].links.length+' targets each, '+external.length+' unique public URLs, guides, media, issue forms and CI checked locally.');
  if(process.argv.includes('--online')) await Promise.all(external.map(online));
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={parse,pages,previewDir,key};
