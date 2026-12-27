'use strict';
// In-process progress only. Never expose this publisher through preload.
// A failed UI subscriber must not interrupt a file transaction.
const {EventEmitter}=require('node:events');
const bus=new EventEmitter();
function subscribe(handler) {
  const safe=event=>{try {handler(event);} catch(e) {console.warn('Task display update failed',e.name);}};
  bus.on('progress',safe);
  return ()=>bus.off('progress',safe);
}
function publish(event) { bus.emit('progress',Object.freeze({...event})); }
module.exports={publish,subscribe};
