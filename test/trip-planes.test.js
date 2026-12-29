'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const {planTrip,drawJourney,reaim,sample,viewport}=require('../src/renderer/pet/journey');

test('moving actor and icon planes match the original trip through both screen edges and re-aim',()=>{
  const width=744,height=422;
  const plane=(w,h)=>createCanvas(w,h).getContext('2d');
  const whole=plane(width,height),combined=plane(width,height);
  const front=plane(480,432),back=plane(168,168);
  const image=createCanvas(400,400),paint=image.getContext('2d');
  paint.fillStyle='#e86d44';paint.fillRect(0,0,400,400);
  paint.fillStyle='#2d3651';paint.fillRect(60,70,80,80);
  const home={x:372,y:384},area={width,height};
  const costumes=[{source:'builtin'},{source:'draw',image,anchor:{x:.04,y:.1}},
    {source:'photo',image,anchor:{x:.95,y:.91}},
    {source:'buddy',image,size:100,style:{body:'cat',ratio:70,tone:'#d69c64',
     neck:'scarf',pack:true,bounds:{x:.04,y:.07,w:.92,h:.86}}}];
  for(const costume of costumes)for(const count of [1,4])for(const undo of [true,false]){
    const left={x:27,y:26},right={x:width-29,y:height-26};
    const trip=planTrip([{taskId:'t',sourcePosition:undo?right:left,targetPosition:undo?left:right,
      count,undo,fileType:'pdf',fileSizeCategory:'heavy',icon:image,iconSize:96}],
      {home,area,drawn:costume.source==='draw'});
    for(const key of trip.frames)for(const fraction of [.12,.73]){
      const ms=(key.start+key.duration*fraction)/trip.speed;
      if(key.action==='CARRYING' && fraction<.2)
        assert.ok(reaim(trip,'t',undo?{x:width-55,y:30}:{x:41,y:height-50},ms));
      whole.clearRect(0,0,width,height);
      combined.clearRect(0,0,width,height);
      const expected=drawJourney(whole,trip,ms,costume);
      let f,b;
      function place(ctx,point,offset){
        const x=Math.round(point.x-ctx.canvas.width/2),y=Math.round(point.y-offset);
        ctx.resetTransform();
        ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
        ctx.translate(-x,-y);
        return [ctx.canvas,x,y];
      }
      const frame=drawJourney(front,trip,ms,costume,(a,icon)=>{
        f=place(front,a,324);b=place(back,icon,84);
        return back;
      });
      assert.deepEqual(frame.grip,expected.grip);
      combined.drawImage(...b);combined.drawImage(...f);
      const a=whole.getImageData(0,0,width,height).data;
      const z=combined.getImageData(0,0,width,height).data;
      let alphaDiff=0;
      for(let i=3;i<a.length;i+=4)if(Math.abs(a[i]-z[i])>16)alphaDiff++;
      assert.ok(alphaDiff<24,[costume.source,count,undo,key.action,fraction,alphaDiff].join(' '));
    }
  }
});

test('the replay surface follows the work area, cart, hand and endpoints',()=>{
  for(const area of [{width:420,height:300},{width:1920,height:1040},{width:3840,height:2090}]){
    for(const drawn of [true,false])for(const count of [1,5]){
      const home={x:area.width*.62,y:area.height*.52};
      const task={taskId:'t',count,sourcePosition:{x:area.width*.42,y:area.height*.42},
        targetPosition:{x:area.width*.69,y:area.height*.65}};
      const plan=planTrip([task],{area,drawn,home});
      const x=0,y=0,{width,height}=viewport(plan);
      assert.ok(x>=0 && y>=0 && x+width<=area.width && y+height<=area.height);
      if(area.width>1800)assert.ok(width*height < area.width*area.height*.78);
      for(let ms=0;ms<plan.duration;ms+=23){
        const a=sample(plan,ms);
        const contains=(x1,y1,x2,y2)=>{
          assert.ok(x<=Math.max(0,x1) && y<=Math.max(0,y1));
          assert.ok(x+width>=Math.min(area.width,x2) && y+height>=Math.min(area.height,y2));
        };
        contains(a.x-a.size*1.2,a.y-a.size*1.8,a.x+a.size*1.2,a.y+a.size*.5);
        for(const p of [a.f.source,a.f.target])contains(p.x-68,p.y-68,p.x+68,p.y+68);
      }
    }
  }
});

test('a late move can expand playback without changing its work-area origin',()=>{
  const task={taskId:'late',count:4,sourcePosition:{x:200,y:307},targetPosition:{x:504,y:513}};
  const area={width:2560,height:1440},home={x:184,y:360};
  const plan=planTrip([task],{area,home,drawn:true});
  const r=viewport(plan),far={x:2450,y:1380};
  assert.ok(r.width < 1000 && r.height < 750);
  assert.ok(reaim(plan,'late',far,0));
  const expanded=viewport(plan);
  assert.ok(expanded.width>far.x && expanded.height>far.y);
  assert.deepEqual(plan.home,home);
  assert.deepEqual(plan.frames.find(f=>f.action==='DELIVERED').target,far);
});
