'use strict';
// Only content-addressed files in the app profile. No caller paths, no
// overwrites and no deletion of modified or still referenced artwork.
const path=require('node:path');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const validKey=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
class ArtworkStore {
  constructor(dir,extension,limit,failed){
    Object.assign(this,{dir,extension,limit,failed});
  }
  file(key){
    if(!validKey(key))this.failed();
    const folder=fs.lstatSync(this.dir,{throwIfNoEntry:false});
    if(folder&&(!folder.isDirectory()||folder.isSymbolicLink()))this.failed();
    return path.join(this.dir,key+this.extension);
  }
  put(content,prefix=hash(content).slice(0,16)){
    const key=hash(content),file=this.file(key);
    fs.mkdirSync(this.dir,{recursive:true});
    let fd;
    try{fd=fs.openSync(file,'wx',0o600);}
    catch(e){
      if(e.code!=='EEXIST')throw e;
      this.verified(key);
      return {key,prefix,created:false};
    }
    // Disk-full and failed flushes must not leave an unusable digest that
    // prevents a retry. Remove only the file created by this exact attempt.
    let identity,complete=false;
    try{
      identity=fs.fstatSync(fd,{bigint:true});
      fs.writeFileSync(fd,content);fs.fsyncSync(fd);
      complete=true;
    }finally{
      fs.closeSync(fd);
      if(!complete&&identity?.ino){
        const current=fs.lstatSync(file,{throwIfNoEntry:false,bigint:true});
        if(current?.isFile()&&current.dev===identity.dev&&current.ino===identity.ino)fs.unlinkSync(file);
      }
    }
    return {key,prefix,created:true};
  }
  verified(key){
    const file=this.file(key);
    const stat=fs.lstatSync(file,{throwIfNoEntry:false});
    if(!stat?.isFile()||stat.isSymbolicLink()||stat.size>this.limit||stat.size<10)this.failed();
    const buf=fs.readFileSync(file);
    if(hash(buf)!==key)this.failed();
    return buf;
  }
  release(key,profiles){
    if(!validKey(key)||Object.values(profiles||{}).some(r=>r?.project===key))return false;
    try{
      this.verified(key);
      fs.unlinkSync(this.file(key));
      return true;
    }catch{return false;}
  }
}
module.exports={ArtworkStore,validKey,hash};
