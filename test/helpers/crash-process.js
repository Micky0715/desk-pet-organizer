'use strict';
// Only runs on private synthetic fixtures created by recovery.test.js.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Journal}=require('../../src/core/journal');
const {realFs}=require('../../src/core/fsops');
const [root,stage]=process.argv.slice(2);
if (path.dirname(root)!==os.tmpdir() || !/^TidyPet-crash-[a-z0-9]+$/i.test(path.basename(root)) ||
    fs.readFileSync(path.join(root,'fixture'),'utf8')!=='synthetic') throw Error('Invalid fixture');
const file=path.join(root,'source','note.txt'), history=path.join(root,'history.json');
const exit=()=>process.exit(73);
const exdev=()=>{throw Object.assign(new Error('simulated volume boundary'),{code:'EXDEV'});};
(async()=>{
  const j=new Journal(history);
  const b=await j.startBatch({scanDir:path.dirname(file)});
  const save=j.save.bind(j);
  j.save=async()=>{
    const it=b.items.at(-1);
    if (stage==='beforeIntent' && it?.status==='moving') exit();
    await save();
    if (stage==='intent' && it?.status==='moving') exit();
    if (stage==='verified' && it?.intent?.phase==='verified') exit();
    if (stage==='restoring' && it?.status==='restoring') exit();
    if (stage==='beforeUndoSummary' && it?.status==='undone' && !b.undo) exit();
  };
  if (['copy','verified','removed'].includes(stage)) {
    j.impl={...realFs,rename:exdev,
      copyFile:async (a,d,flags)=>{
        if (stage==='copy') {fs.writeFileSync(d,'part',{flag:'wx'});exit();}
        await realFs.copyFile(a,d,flags);
      },
      unlink:async f=>{await realFs.unlink(f);if (stage==='removed') exit();},
    };
  }
  if (stage==='renamed') j.impl={...realFs,rename:async(a,d)=>{await realFs.rename(a,d);exit();}};
  await j.move(b,{name:'note.txt',path:file},path.join(root,'out'));
  if (stage==='restored') j.impl={...realFs,rename:async(a,d)=>{await realFs.rename(a,d);exit();}};
  if (stage==='beforeUndoSummary' || stage==='restored' || stage==='restoring') await j.undo(b.id);
  throw Error('Crash injection point not reached: '+stage);
})().catch(e=>{ console.error(e);process.exit(1); });
