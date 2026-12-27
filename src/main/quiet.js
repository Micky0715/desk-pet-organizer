'use strict';
// Query the shell notification policy, never the contents of the display.
let query,unsupported=false,last=0,policy=0;
// QUNS_QUIET_TIME applies to unsolicited notifications during a new user's
// first hour. A user-initiated drag or receipt is part of the active task.
// Presentation, lock and full-screen states take precedence in the Shell.
function blocks(state,requested=false) {
  return [1,2,3,4,7].includes(state)||(state===6&&!requested);
}
function isQuiet(requested=false) {
  if (process.platform!=='win32' || unsupported) return false;
  if (Date.now()-last<(requested?250:2300)) return blocks(policy,requested);
  last=Date.now();
  try {
    query ||= require('koffi').load('shell32.dll')
      .func('int32_t __stdcall SHQueryUserNotificationState(_Out_ int *state)');
    const state=[0];
    policy=query(state)===0 ? state[0] : 0;
  } catch {unsupported=true;}
  return blocks(policy,requested);
}
function presentationPause(active=()=>isQuiet(true)) {
  let held=null;
  const pending=w=>!!w&&held===w;
  const cancel=w=>{if(pending(w))held=null;};
  function defer(w) {
    if(!active()){cancel(w);return false;}
    held=w;
    if(w.isVisible())w.hide();
    return true;
  }
  function sync(w,show) {
    if(!w||w.isDestroyed()){cancel(w);return;}
    if(!w.isVisible()&&!pending(w))return;
    if(active()){
      if(w.isVisible()){held=w;w.hide();}
    }else if(pending(w)){
      held=null;
      show();
    }
  }
  return {defer,sync,pending,cancel};
}
module.exports={isQuiet,blocks,presentationPause};
