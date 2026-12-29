'use strict';
const {ArtworkStore}=require('./artwork-store');
const fail=()=>{throw Error('画稿不完整，请重新选择');};

// Keep the two transparent planes intact, including their whitespace. Two
// sketches with identical trimmed exports can have very different ink.
function layers(input) {
  const result={v:1};
  for(const name of ['ink','paint']){
    const value=input?.[name];
    if(typeof value!=='string'||value.length>2e6||!/^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(value))fail();
    const bytes=Buffer.from(value.slice(22),'base64');
    if(bytes.length<48||bytes.toString('hex',0,8)!=='89504e470d0a1a0a'||
       bytes.toString('ascii',12,16)!=='IHDR'||bytes.readUInt32BE(16)!==480||bytes.readUInt32BE(20)!==480||
       bytes.toString('ascii',bytes.length-8,bytes.length-4)!=='IEND')fail();
    result[name]=value;
  }
  return result;
}

class DrawingProjects extends ArtworkStore {
  constructor(dir){super(dir,'.tdraw',4000100,fail);}
  write(data){
    return this.put(Buffer.from(JSON.stringify(layers(data))));
  }
  read(key){
    const data=JSON.parse(this.verified(key).toString('utf8'));
    if(data.v!==1)fail();
    return layers(data);
  }
}
module.exports={DrawingProjects};
