'use strict';
// Input and manual labels stay in the private evaluation workspace. The exported
// aggregate has no image data, account names, source paths or EXIF information.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {overlap}=require('./field-views');

const species=['cat','dog'];
const safeDiv=(n,d)=>d?n/d:0;
function classification(rows,variant){
  const table={cat:{cat:0,dog:0,other:0},dog:{cat:0,dog:0,other:0}};
  let unavailable=0;
  for(const r of rows){
    const truth=r.subjects[0];
    assert.ok(species.includes(truth));
    const vote=r.error?'other':r[variant]?.body||'other';
    if(r.error||!r[variant])unavailable++;
    assert.ok(vote in table[truth]);
    table[truth][vote]++;
  }
  const n=rows.length;
  const correct=table.cat.cat+table.dog.dog;
  const generic=table.cat.other+table.dog.other;
  const classMetrics={};
  for(const k of species){
    const precision=safeDiv(table[k][k],table.cat[k]+table.dog[k]);
    const recall=safeDiv(table[k][k],table[k].cat+table[k].dog+table[k].other);
    classMetrics[k]={precision,recall,f1:safeDiv(2*precision*recall,precision+recall)};
  }
  return {n,table,correct,incorrect:n-generic-correct,generic,unavailable,
    accuracy:safeDiv(correct,n),coveredAccuracy:safeDiv(correct,n-generic),
    coverage:safeDiv(n-generic,n),fallback:safeDiv(generic,n),...classMetrics,
    macroF1:(classMetrics.cat.f1+classMetrics.dog.f1)/2};
}
function percentile(a,p){
  if(!a.length)return null;
  const sorted=a.slice().sort((a,b)=>a-b);
  return sorted[Math.max(0,Math.ceil(a.length*p)-1)];
}
function location(rows,heads){
  const annotated=rows.filter(r=>heads[r.id-1].rect);
  const ious=annotated.map(r=>{
    const [x0,y0,x1,y1]=heads[r.id-1].rect;
    return r.error?0:overlap(r.proposal?.box,{x:x0*r.w,y:y0*r.h,w:(x1-x0)*r.w,h:(y1-y0)*r.h});
  });
  const passed=ious.filter(i=>i>=.50).length;
  // Application-side review indicator and measured need for recropping are
  // separate. The former has no access to reference annotations.
  const warn=rows.filter(r=>!r.rendered||!r.proposal||r.proposal.score<.60||r.coverage?.center<.5).length;
  return {n:rows.length,annotated:ious.length,unreadable:rows.length-ious.length,
    meanIou:safeDiv(ious.reduce((a,b)=>a+b,0),ious.length),passed,at50:safeDiv(passed,ious.length),
    notVerified:rows.length-passed,manualOrUnverifiable:safeDiv(rows.length-passed,rows.length),
    reviewIndicator:warn,reviewRate:safeDiv(warn,rows.length)};
}
function timing(rows,key){
  const spent=rows.map(key).filter(t=>Number.isFinite(t));
  return {n:spent.length,p50:percentile(spent,.5),p95:percentile(spent,.95),max:percentile(spent,1)};
}
function summarize(rows,heads){
  assert.equal(rows.length,heads.length);
  rows.forEach((r,i)=>{
    assert.equal(r.id,i+1);assert.equal(heads[i].id,r.id);
    assert.equal(heads[i].sha256,r.sha256);
  });
  const single=rows.filter(r=>r.subjects.length===1);
  const multi=rows.filter(r=>r.subjects.length>1);
  const negatives=rows.filter(r=>!r.subjects.length);
  const stable=classification(single,'proposal'),candidate=classification(single,'candidate');
  const accepts=k=>negatives.filter(r=>r[k]||r.variants?.selected).length;
  const negative={n:negatives.length,baseline:accepts('proposal'),candidate:accepts('candidate'),
    falseAcceptRate:safeDiv(accepts('proposal'),negatives.length),
    renderedFallbacks:negatives.filter(r=>r.rendered&&!r.proposal).length};
  const baselineTime=timing(rows,r=>r.headMs);
  const trialTime=timing(rows,r=>r.headMs+r.recheckMs);
  const changes=rows.filter(r=>!r.error&&(r.proposal?.body||'other')!==(r.candidate?.body||'other'))
    .map(r=>[r.id,r.group,r.proposal?.body||'other',r.candidate?.body||'other']);
  const gates={
    netCorrect:candidate.correct>=stable.correct+2,
    macroF1:candidate.macroF1>stable.macroF1,
    classRecall:species.every(k=>candidate[k].recall>=stable[k].recall-.02),
    coverage:candidate.coverage>=stable.coverage,
    negative:negative.candidate<=negative.baseline,
    latency:trialTime.p50!=null&&baselineTime.p50!=null&&trialTime.p50<=baselineTime.p50+80
  };
  const strata={};
  for(const group of new Set(single.map(r=>r.group))){
    const set=single.filter(r=>r.group===group);
    const hits=k=>set.filter(r=>!r.error&&r[k]?.body===r.subjects[0]).length;
    strata[group]={n:set.length,stable:hits('proposal'),candidate:hits('candidate'),locations:location(set,heads)};
  }
  return {n:rows.length,errors:rows.filter(r=>r.error).length,rendered:rows.filter(r=>r.rendered).length,
    single:{stable,candidate,locations:location(single,heads)},multi:location(multi,heads),negative,strata,
    timingMs:{head:baselineTime,headWithRecheck:trialTime,pairedPipeline:timing(rows,r=>r.previewMs)},
    peakRssMiB:Math.max(...rows.map(r=>r.rss))/1048576,changes,gates,pass:Object.values(gates).every(Boolean)};
}

if(require.main===module){
  const [input,output]=process.argv.slice(2);
  const read=(dir,file)=>fs.readFileSync(path.join(dir,file),'utf8');
  const labels=JSON.parse(read(input,'heads.json'));
  const manifest=require('./field-review').sourceRows(input);
  const rows=read(output,'results.jsonl').trim().split('\n').map(s=>JSON.parse(s));
  assert.equal(rows.length,200);
  rows.forEach((r,i)=>{assert.equal(r.sha256,manifest[i].sha256);assert.deepEqual(r.subjects,manifest[i].subjects);});
  const report={inputs:JSON.parse(read(input,'lock.json')),model:require('../../src/vision/head-model.json').sha256,
    ...summarize(rows,labels)};
  const round=(_,v)=>typeof v==='number'?Number(v.toFixed(5)):v;
  console.log(JSON.stringify(report,round,2));
}
module.exports={summarize,classification,location,timing};
