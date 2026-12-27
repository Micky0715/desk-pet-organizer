'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const os=require('node:os');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {build}=require('./fixtures/build');
const {metrics,timing}=require('./metrics');
const cases=lines('cases.jsonl'),labels=lines('expected/topics.jsonl');
const versions=['v0.5.0','v0.6.0'];
function lines(name) {
  return fs.readFileSync(path.join(__dirname,name),'utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line));
}
const dataset=createHash('sha256').update(JSON.stringify([cases,labels])).digest('hex');
assert.equal(cases.length,new Set(cases.map(c=>c.id)).size);
assert.ok(cases.length>=200);
assert.deepEqual(cases.map(c=>c.id),labels.map(c=>c.id));
const expected=new Map(labels.map(e=>[e.id,e]));

// Run both classifiers against identical extractor and metadata inputs. Only
// the scorer has access to labels. Time whole sets because support is shared.
async function worker(version) {
  assert.ok(versions.includes(version));
  const root=version===versions[0]?'./baseline/v0.5.0/':'../src/core/';
  const {suggestTopics}=require(root+'topics');
  const {Journal}=require(root+'journal');
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'TidyPet-eval-'));
  const rows=[],times=[],groups=[];
  let recovered=0,moved=0,collisions=0;
  try {
    for (const set of new Set(cases.map(c=>c.set))) {
      assert.match(set,/^g\d+$/);
      const list=cases.filter(c=>c.set===set),dir=path.join(tmp,set);
      const {files,bytes,getExtractor}=await build(dir,list);
      const samples=[];
      let classified;
      for (let run=0;run<3;run++) {
        const extractor=getExtractor();
        const started=performance.now();
        const {suggestions}=await suggestTopics(files,{extractor});
        samples.push(performance.now()-started);
        const prediction=Array(list.length).fill(null);
        for (const g of suggestions) for (const i of g.ids) {
          assert.equal(prediction[i],null,'duplicate recommendation');
          prediction[i]=g.name;
        }
        if (classified) assert.deepEqual(prediction,classified);
        classified=prediction;
      }
      times.push(...samples);
      const scored=list.map((c,i)=>({...expected.get(c.id),predicted:classified[i]}));
      rows.push(...scored);
      groups.push({set,...metrics(scored),...timing(samples)});

      // Independent restoration round trip for every case, regardless of its
      // prediction. No ambiguous recommendation is accepted by this test.
      const output=path.join(tmp,'archive-'+set),log=path.join(tmp,set+'.json');
      fs.mkdirSync(output);
      for (const c of list.filter(c=>c.collision)) {
        fs.writeFileSync(path.join(output,c.name),'pre-existing',{flag:'wx'});
        collisions++;
      }
      const journal=new Journal(log).load();
      const batch=await journal.startBatch({scanDir:dir,targetRoot:output,label:'Synthetic round trip'});
      for (const f of files) {
        const item=await journal.move(batch,f,output);
        if (item.status==='moved') {
          moved++;
          assert.equal(fs.existsSync(f.path),false);
          assert.deepEqual(fs.readFileSync(item.dest),bytes.get(f.name));
        }
      }
      const fresh=new Journal(log).load();
      const {results}=await fresh.undo(batch.id);
      for (const f of files) {
        if (results.find(r=>r.name===f.name && r.ok) && fs.existsSync(f.path) &&
            fs.readFileSync(f.path).equals(bytes.get(f.name))) recovered++;
      }
      for (const c of list.filter(c=>c.collision)) assert.equal(fs.readFileSync(path.join(output,c.name),'utf8'),'pre-existing');
    }
    const byScenario={};
    for(const key of new Set(rows.map(r=>r.scenario))) byScenario[key]=metrics(rows.filter(r=>r.scenario===key));
    return {version,dataset,node:process.version,os:os.platform()+' '+os.release()+' '+os.arch(),
      ...metrics(rows),moved,recovered,collisions,restoreRate:recovered/rows.length,
      ...timing(times),peakRSSMiB:process.resourceUsage().maxRSS/1024,
      groups,byScenario,disagreements:rows.filter(r=>r.topic!==r.predicted).map(({id,topic,predicted})=>({id,topic,predicted}))};
  } finally {
    assert.equal(path.dirname(tmp),path.resolve(os.tmpdir()));
    assert.match(path.basename(tmp),/^TidyPet-eval-[A-Za-z0-9]+$/);
    fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3});
  }
}
function compare() {
  const requested=process.argv.find(x=>x.startsWith('--only='))?.split('=')[1];
  if (requested) assert.ok(versions.includes(requested));
  const results=(requested?[requested]:versions).map(version=>{
    const json=execFileSync(process.execPath,[__filename,'--worker',version],{encoding:'utf8',windowsHide:true});
    const result=JSON.parse(json);
    if (process.argv.includes('--save')) {
      const dir=path.join(__dirname,'reports');
      fs.mkdirSync(dir,{recursive:true});
      fs.writeFileSync(path.join(dir,version+'.json'),JSON.stringify(result,null,2)+'\n');
    }
    const {disagreements,groups,byScenario,...summary}=result;
    console.log(summary);
    assert.equal(result.recovered,result.total,'incomplete recovery');
    return result;
  });
  if (results.length===2) {
    const [before,after]=results;
    assert.equal(before.dataset,after.dataset);
    assert.ok(after.precision>=before.precision && after.f1>=before.f1 && after.blocked>=before.blocked,'quality regression');
    for (const key of ['multiple-codes','code-mismatch','reused-code','ocr-failed','old-project']) {
      assert.equal(after.byScenario[key].assigned,0,'unsafe suggestion for '+key);
    }
  }
}
if (process.argv[2]==='--worker') worker(process.argv[3]).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e);process.exitCode=1;});
else compare();
