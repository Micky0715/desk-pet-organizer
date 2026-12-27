'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {createHead}=require('../../src/vision/head-detector');
const {decode}=require('../../src/vision/preprocessing');
const {indicators,prompt}=require('../../src/vision/head-evidence');
const {recheck}=require('../../src/vision/head-review');
const sha=b=>createHash('sha256').update(b).digest('hex');
const sources={
  dataset:'0d0ce6f8799bc84e8acb568d1b9b891853d1cc822f9a1d6a4d084fc7e24e109f',
  quality:'d56b0b7a9c3efa88577c95180faa26cc3b535095146ce1ff00f636c6f765a523',
  challenge:'4b9fd91482eabef22116af7d6215235a28a4d1c80dced82191ba36c78b0768a8',
};
async function main(){
  const [dir,output,...subsets]=process.argv.slice(2);
  const detector=await createHead();
  const result=[];
  try{
    const authors=new Map(),photos=new Set();
    for(const subset of subsets){
      const folder=path.join(dir,subset);
      const list=fs.readFileSync(path.join(folder,'selected.jsonl'));
      assert.ok(sources[subset]&&sha(list)===sources[subset],subset+' manifest mismatch');
      for(const line of list.toString('utf8').trim().split('\n')){
        const r=JSON.parse(line);
        assert.match(r.id,/^[0-9a-f]{16}$/);
        assert.ok(!photos.has(r.sha256));
        assert.ok(!authors.has(r.author)||authors.get(r.author)===subset);
        authors.set(r.author,subset);photos.add(r.sha256);
        const image=fs.readFileSync(path.join(folder,'originals',r.id+'.jpg'));
        assert.equal(sha(image),r.sha256);
        let input;
        try{input=await decode(image);}
        catch(error){
          result.push({subset,group:r.group,subjects:r.subjects,sha256:r.sha256,invalid:error.message});
          console.log('rejected',subset,r.id,error.message);
          continue;
        }
        const maps=[];
        const t=performance.now();
        const variants=await detector.compare(input,maps);
        const features=indicators(maps);
        const crop=await recheck(detector,input,variants);
        const runtime=performance.now()-t;
        const live=await detector.locate(input);
        const hint=prompt(features);
        assert.deepEqual(live,hint&&crop?{...crop,hint}:crop);
        result.push({subset,group:r.group,subjects:r.subjects,sha256:r.sha256,
          score:variants.selected?.score||0,original:variants.selected?.body||null,reviewed:crop?.body||null,
          features,runtime,hint:live?.hint||null});
        if(result.length%50===0)console.log(subset,result.length);
      }
    }
  }finally{await detector.dispose();}
  fs.writeFileSync(output,JSON.stringify(result,null,1)+'\n',{flag:'wx'});
}
main().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});