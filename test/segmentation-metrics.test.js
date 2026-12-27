'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {metrics,boundary,stats}=require('../eval/pet-cutout/metrics');
test('Two equal segmentation masks have no missing subject or leakage',()=>{
  const a=Uint8Array.from([0,1,0,0,1,0,0,1,0]);
  const s=metrics(a,a,3,3);
  for(const key of ['iou','precision','recall','dice','boundaryF1'])assert.equal(s[key],1,key);
  assert.equal(s.missing,0);
  assert.equal(s.residue,0);
  assert.equal(boundary(a,3,3).length,3);
});
test('Empty and full predictions, boundary offsets and asymmetric foreground',()=>{
  const g=Uint8Array.from([0,0,1,0,0,0,1,1,0,0]);
  const empty=new Uint8Array(10);
  assert.equal(metrics(empty,g,5,2).missing,1);
  assert.equal(metrics(empty,g,5,2).boundaryF1,0);
  const full=metrics(empty.fill(1),g,5,2);
  assert.equal(full.residue,1);assert.equal(full.precision,.3);
  const p=Uint8Array.from([0,1,1,0,0,0,0,1,0,0]);
  const m=metrics(p,g,5,2);
  assert.equal(m.iou,.5);assert.equal(m.precision,2/3);
  assert.equal(m.dice,2/3);assert.equal(m.boundaryF1,1);
  assert.equal(m.residue,1/7);
  assert.throws(()=>metrics(p,g,5,3));
  assert.throws(()=>metrics(p,new Uint8Array(10),5,2));
  assert.deepEqual(stats([1,20,2,5,6]),{p50:5,p95:20,mean:6.8});
});

test('A true full-frame portrait has no measurable background or internal boundary',()=>{
 const full=new Uint8Array(16).fill(1);
 const m=metrics(full,full,4,4);
 assert.equal(m.iou,1);assert.equal(m.residue,null);assert.equal(m.boundaryF1,null);
});
