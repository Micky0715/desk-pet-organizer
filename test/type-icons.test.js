'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {startTypeIcons}=require('../src/main/type-icons');
const {setImmediate:tick}=require('node:timers/promises');
const dir='C:\\TidyPet\\resources';
const items=[{name:'salary private.PDF'},{name:'Private 2.pdf'},{name:'third.jpg'}];
const routes=items.map((_,i)=>({taskId:'t'+(i+1)}));
const png='data:image/png;base64,AA==';
const image=url=>({isEmpty:()=>false,toDataURL:()=>url});

test('icon requests contain a literal placeholder and a known extension, never the filename',async()=>{
  const calls=[];
  const icons=startTypeIcons(routes,items,dir,(path,options)=>{
    calls.push([path,options.size]);return image(png);
  });
  assert.deepEqual(icons,{});
  await tick();
  assert.deepEqual(calls,[['C:\\TidyPet\\resources\\tidypet-file-type.pdf','normal'],
    ['C:\\TidyPet\\resources\\tidypet-file-type.jpg','normal']]);
  assert.deepEqual(icons,{t1:png,t2:png,t3:png});
  assert.deepEqual(Object.keys(routes[0]),['taskId']);
});

test('unsafe icons, remote paths, unknown types and invalid task IDs do not reach Windows',async()=>{
  let calls=0;
  const ask=()=>calls++;
  for(const name of ['a.lnk','b.url','c.exe','d.dll','e.ico','a.svg','no-suffix','photo.jpg:stream','a.private-format'])
    startTypeIcons(routes,[{name}],dir,ask);
  startTypeIcons(routes,items,'\\\\other\\share',ask);
  startTypeIcons([{taskId:'t1.0'},{taskId:'toString'},{taskId:'t5'},...routes],items,dir,ask);
  await tick();assert.equal(calls,0);
});

test('errors or large and non-PNG content leave the vector fallback available',async()=>{
  const lost=[];
  for(const fn of [()=>{throw Error('not found');},()=>Promise.reject(Error('disabled')),()=>({isEmpty:()=>true}),
    ()=>image('file:///not-an-icon'),()=>image(png+'A'.repeat(65536)),()=>new Promise(()=>{})])
    lost.push(startTypeIcons(routes,items,dir,fn));
  await tick();assert.ok(lost.every(r=>!Object.keys(r).length));
});
