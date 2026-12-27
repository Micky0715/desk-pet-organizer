'use strict';
// Query the shell notification policy, never the contents of the display.
let query,unsupported=false,last=0,blocked=false;
function isQuiet() {
  if (process.platform!=='win32' || unsupported) return false;
  if (Date.now()-last<2500) return blocked;
  last=Date.now();
  try {
    query ||= require('koffi').load('shell32.dll')
      .func('int32_t __stdcall SHQueryUserNotificationState(_Out_ int *state)');
    const state=[0];
    blocked=query(state)===0 && [1,2,3,4,6,7].includes(state[0]);
  } catch {unsupported=true;}
  return blocked;
}
module.exports={isQuiet};
