'use strict';
const {recheck:experiment,rechecked,spec}=require('../../src/vision/head-review');
const frozen=require('../../models/experiments/field-v1.json');
for(const [key,value] of Object.entries(spec))require('node:assert/strict').deepEqual(value,frozen[key]);
if(require.main===module){
  const rows=JSON.parse(require('node:fs').readFileSync(process.argv[2],'utf8'));
  const changes=[];
  let hit=0,error=0,generic=0;
  for(const r of rows){
    const vote=rechecked(r.variants)?.body||'other';
    if(r.body!==vote)changes.push([r.id,r.body,vote,r.group]);
    if(vote===r.group)hit++;
    else if(vote==='other')generic++;
    else error++;
  }
  console.log({hit,error,generic,changes});
}
module.exports={experiment,rechecked};
