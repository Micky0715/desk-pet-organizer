'use strict';
// Only the caller's newly allocated workspace is disposable. Never discover
// old test folders by prefix. Failures keep the profile for investigation.
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const assert=require('node:assert/strict');

function testWorkspace() {
  const parent=fs.realpathSync(os.tmpdir());
  const prefix=path.join(parent,'TidyRun-');
  const handle=fs.mkdtempDisposableSync?.(prefix);
  const root=handle?.path||fs.mkdtempSync(prefix);
  const initial=fs.lstatSync(root,{bigint:true});
  return {
    root,env:{TEMP:root,TMP:root,TMPDIR:root},
    finish(){
      const current=fs.lstatSync(root,{bigint:true});
      assert.ok(current.isDirectory()&&!current.isSymbolicLink());
      assert.equal(current.dev,initial.dev);
      assert.equal(current.ino,initial.ino);
      assert.equal(fs.realpathSync(root),root);
      assert.equal(path.dirname(root),parent);
      assert.match(path.basename(root),/^TidyRun-[A-Za-z0-9]{6}$/);
      try{
        if(handle)handle.remove();
        else fs.rmSync(root,{recursive:true,maxRetries:4,retryDelay:200});
        console.log('[checks] Released this run’s temporary profile.');
      }catch(error){
        if(!['EBUSY','EPERM','ENOTEMPTY'].includes(error.code))throw error;
        console.warn('[checks] Test profile still busy. Kept for inspection:',root);
      }
    }
  };
}
module.exports={testWorkspace};
