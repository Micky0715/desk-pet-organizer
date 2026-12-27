'use strict';
const {delay,until}=require('../isolated');

// A single, round kitten drawn with the creator's own brush. All points are
// local fractions of its canvas. Each stroke starts and ends with mouse input.
const outline=[
  [84,198],[83,162],[88,98],[94,65],[102,53],[112,54],[143,72],[185,102],
  [213,96],[251,95],[293,99],[332,68],[363,51],[374,51],[382,63],[390,109],[392,166],[390,193],
  [408,216],[419,249],[418,288],[408,315],[384,342],[356,356],[330,363],
  [350,391],[348,405],[336,418],[307,418],[287,407],[282,394],[272,416],[247,422],[222,422],
  [204,411],[196,394],[189,411],[173,419],[145,417],[131,405],[132,392],[148,364],
  [116,354],[92,341],[71,318],[59,288],[58,253],[65,223],[84,198],[84,198],
];
const ink='#49362d',peach='#f6a880',blush='#ed9083',cream='#fff7e4';
const strokes=[
  [ink,14,outline,2],[cream,0,[[238,201],[238,201]],1],
  [peach,17,[[115,140],[117,101],[146,123]],2],
  [peach,17,[[332,122],[362,101],[363,141]],2],
  ['#dd9159',15,[[219,127],[220,144]],2],
  ['#dd9159',15,[[251,126],[250,144]],2],
  [ink,24,[[164,229],[164,240],[164,243]],2],
  [ink,24,[[313,229],[313,240],[313,243]],2],
  [ink,10,[[208,263],[210,277],[227,277],[239,261],[250,277],[267,277],[270,262]],1],
  [blush,17,[[114,264],[145,262]],2],[blush,17,[[334,262],[363,264]],2],
  [ink,9,[[95,237],[49,228]],2],[ink,9,[[95,273],[45,281]],2],
  [ink,9,[[384,237],[430,228]],2],[ink,9,[[384,273],[434,281]],2],
  ['#428775',14,[[185,352],[213,359],[261,359],[287,352]],2],
  ['#eead50',26,[[237,365],[239,368]],2],
];
async function draw(c,cap) {
  await c.visible('#draw');
  const snapshots=[];
  for(const [color,width,line,step] of strokes) {
    await c.input('#color',color);
    if(!width)await c.click('[data-tool=fill]');
    else await c.input('#brushSize',width);
    await c.stroke(line.map(([x,y])=>[x/480,y/480]),async ({i,x,y,end})=>{
      if ((i+1)%step===0 || end) snapshots.push(await cap.shot(c,{delayMs:60,point:{x,y}}));
      else await delay(18);
    });
    if(!width){
      const argb=await c.js('(()=>{const g=document.querySelector("#draw").getContext("2d");return [[235,198],[13,12]].map(([x,y])=>Array.from(g.getImageData(x,y,1,1).data));})()');
      if(argb[0].join()!=='255,247,228,255'||argb[1][3]!==0)throw Error('Unexpected bucket coverage '+argb);
      await c.click('[data-tool=brush]');
    }
  }
  await until(()=>c.js('!document.getElementById("go").disabled'),'finished artwork');
  await delay(280);
  return snapshots;
}
module.exports={draw,strokes};
