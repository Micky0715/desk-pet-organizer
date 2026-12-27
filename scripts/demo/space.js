'use strict';
// Our simulated 1920x1140 desktop is mapped into the working area above
// the drawn taskbar. This mapping drives both the test view and renderer.
const stage={x:0,y:0,width:1920,height:1010};
const home={x:1555,y:859};
function project({x,y}){return{x:Math.round(x),y:Math.round(y*.90)};}
function center(item){return project({x:item.x+12+25,y:item.y+14+25});}
module.exports={stage,home,project,center};
