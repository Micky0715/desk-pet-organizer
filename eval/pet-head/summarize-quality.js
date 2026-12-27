'use strict';
// Follow-up set disjoint from both calibration sources. Report the warning
// as a prompt, never as a rejection or a successful classification.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const spec=require('../../models/experiments/quality-v1.json');
const {classification,timing}=require('./summarize-field');
const {prompt}=require('../../src/vision/head-evidence');

function series(rows){
  const proposals=rows.filter(r=>r.reviewed);
  const warned=proposals.filter(r=>r.hint);
  return {n:rows.length,proposals:proposals.length,warned:warned.length,
    checkSubject:warned.filter(r=>r.hint==='check-subject').length,
    checkFrame:warned.filter(r=>r.hint==='check-frame').length,
    warningRate:warned.length/rows.length,
    unflaggedProposals:proposals.length-warned.length,latencyMs:timing(rows,r=>r.runtime)};
}

function summarize(rows){
  assert.equal(rows.length,700);
  assert.equal(new Set(rows.map(r=>r.sha256)).size,rows.length);
  const usable=rows.filter(r=>!r.invalid);
  for(const row of usable)assert.equal(row.hint,row.reviewed?prompt(row.features):null);
  const holdout=usable.filter(r=>r.subset==='challenge');
  assert.equal(holdout.length,240);
  const pet=holdout.filter(r=>r.subjects.length===1),neg=holdout.filter(r=>!r.subjects.length);
  assert.equal(pet.length,160);assert.equal(neg.length,80);
  const positive=series(pet),negative=series(neg);
  const run=name=>classification(pet.map(r=>({subjects:r.subjects,vote:r[name]?{body:r[name]}:null})),'vote');
  const changed=pet.filter(r=>r.reviewed!==r.original);
  const right=r=>r.subjects[0]===r.reviewed;
  const gates={
    warningsOnNonPets:negative.warningRate>=spec.gates.minWarnNegative,
    warningsOnSinglePets:positive.warningRate<=spec.gates.maxWarnSingle,
  };
  return {
    total:rows.length,invalidDecodes:rows.length-usable.length,
    calibration:series(usable.filter(r=>r.subset==='quality')),
    holdout:{sha256:spec.holdout,positive,negative,correctButWarned:pet.filter(r=>right(r)&&r.hint).length,
      baseline:run('original'),reviewed:run('reviewed'),changed:changed.length,
      corrected:changed.filter(right).length,regressions:changed.filter(r=>r.original===r.subjects[0]).length},
    gates,pass:Object.values(gates).every(Boolean)};
}
if(require.main===module){
  const data=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
  console.log(JSON.stringify(summarize(data),(_,v)=>typeof v==='number'?Number(v.toFixed(5)):v,2));
}
module.exports={summarize};
