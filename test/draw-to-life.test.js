'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createCanvas}=require('@napi-rs/canvas');
const {DrawingProjects}=require('../src/main/drawing-project');
const {stage,sourceRect,landing,plan,sample,scene,duration,phases,contact,launch}=require('../src/renderer/birth/flight');

function layout({area={x:0,y:0,width:1920,height:1040},
  initial={x:420,y:130,width:1080,height:780},
  box={x:64,y:84,w:352,h:328},size=92,place='keep',zoom=1}={}){
  const {dir,panel}=stage(area,initial,place);
  const s=Math.min(480,panel.width*.55,panel.height*.55)/zoom;
  const rect={x:panel.width*.055/zoom,y:panel.height*.31/zoom,width:s,height:s};
  const start=sourceRect({rect,box},panel,zoom,area);
  const pet={...landing(area,panel,dir,start,place),width:220,height:250};
  const route=plan(area,start,pet,box,size);
  return {area,dir,panel,pet,route};
}
const near=(a,b,eps=.001)=>assert.ok(Math.abs(a-b)<=eps,a+' != '+b);

test('ink starts on the actual CSS crop, presses at its base, clears the real edge and lands twice more',()=>{
  const {route,panel,dir,pet}=layout();
  assert.equal(dir,-1);
  const at=t=>sample(route,t);
  for(const key of ['x','y','width','height'])near(at(0)[key],route.start[key]);
  near(at(375).y,at(0).y);
  assert.ok(at(375).height/at(0).height>.75&&at(375).height/at(0).height<.85);
  assert.ok(at(515).height>at(0).height*1.07);
  assert.ok(at(720).y<at(launch).y-130);
  assert.ok(at(720).rotation<-.08&&at(720).rotation>-.21);
  const cross=Array.from({length:65},(_,i)=>at(430+i*10)).find(f=>f.x<panel.x);
  assert.equal(cross.phase,'AIRBORNE');
  assert.ok(cross.x+cross.width/2>panel.x);
  near(at(contact).y,route.end.y);
  near(at(contact+68).height/route.end.height,.79,.01);
  assert.ok(at(1275).y<at(1440).y&&at(1440).y<at(contact).y);
  assert.ok(at(1610).ask>.8&&at(1850).heart>.8);
  near(at(duration).x,pet.x+110);near(at(duration).y,pet.y+240.5);
  near(at(duration).height,150*.92*328/352);
  near(at(duration).rotation,0);
  assert.deepEqual(at(duration+900),at(duration));
  assert.deepEqual([...new Set(Array.from({length:199},(_,i)=>at(i*10).phase))],phases);
});

test('automatic landings seek a free gap on the same monitor, explicit corners always win',()=>{
  const {area,panel,dir,route}=layout();
  const dots=Array.from({length:40},(_,i)=>({x:38+76*Math.floor(i/10),y:32+i%10*101}));
  const choose=(icons,place='keep')=>landing(area,panel,dir,route.start,place,icons);
  const normal=choose([]);
  assert.deepEqual(choose([{x:-30,y:662}]),normal);
  const next=choose(dots);
  assert.ok(next.x>=panel.x+panel.width-2&&next.x+220<=area.width);
  assert.deepEqual(choose(dots,'bl'),choose([],'bl'));
  const close=choose([{x:normal.x+110,y:normal.y+199}]);
  assert.notDeepEqual(close,normal);
  assert.ok(close.x+220<=panel.x+2&&close.y>=area.y&&close.y+250<area.height);
});

test('a drawing keeps its own orientation and grip through the heavy receipt and trolley motions',()=>{
  const {planTrip,sample:at}=require('../src/renderer/pet/journey');
  const {drawActor,inkMotion,pose}=require('../src/renderer/pet/actor');
  const config={drawn:true,home:{x:150,y:770},area:{width:1280,height:840}};
  const r={sourcePosition:{x:420,y:580},targetPosition:{x:850,y:490},count:1};
  const route=planTrip([{...r,fileSizeCategory:'heavy'}],config);
  assert.ok(route.duration>planTrip([r],config).duration);
  const point=(action,k,trip=route)=>{
    const leg=trip.frames.find(a=>a.action===action);
    return at(trip,(leg.start+leg.duration*k)/trip.speed);
  };
  assert.equal(point('NOTICE',.5).pose.prop,'ask');
  assert.ok(point('PICKING_UP',.47).pose.strain>.9);
  assert.equal(point('CARRYING',.7).pose.sweat,true);
  assert.equal(point('DELIVERED',.42).pose.prop,'heart');
  assert.equal(point('CARRYING',.5,planTrip([{...r,count:4}],config)).hold,'cart');
  assert.equal(inkMotion(pose('LOOKING',730)).prop,'ask');
  const c=createCanvas(400,400).getContext('2d'),image=createCanvas(240,240);
  const anchor={x:.7,y:.36};
  for(const dir of [1,-1])for(const k of [.24,.38,.57,.71,.95]){
    const p={...point('CARRYING',k).pose,dir};
    const actual=drawActor(c,{source:'draw',image,x:200,y:300,pose:p,hold:'file',size:180,anchor});
    const {sx,sy,angle:a}=inkMotion(p,'file');
    const u=(anchor.x-.5)*180*sx,v=(anchor.y-1)*180*sy;
    near(actual.grip.x,actual.x+u*Math.cos(a)-v*Math.sin(a));
    near(actual.grip.y,actual.y+u*Math.sin(a)+v*Math.cos(a));
  }
});

test('DIP zoom and fractional origin are applied once, never multiplied by desktop DPI',()=>{
  const area={x:-2048,y:-172,width:2048,height:1107};
  const content={x:-1720,y:-30,width:1200,height:779};
  const r=sourceRect({rect:{x:211.25,y:113.75,width:360,height:360},
    box:{x:72,y:218,w:199,h:8}},content,1.25,area);
  near(r.x,-1720+(211.25+(72+199/2)*.75)*1.25);
  near(r.y,-30+(113.75+226*.75)*1.25);
  near(r.width,199*.75*1.25);near(r.height,8*.75*1.25);
});

test('negative displays, taskbars, edge/full-size windows, 4 sizes × 5 scales × 6 drawings stay on one work area',()=>{
  let cases=0;
  for(const [w,h] of [[1366,768],[1920,1080],[2560,1440],[3840,2160]]){
    for(const dpi of [1,1.25,1.5,1.75,2]){
      const width=Math.floor(w/dpi)-31,height=Math.floor(h/dpi)-47;
      const area={x:-width-17,y:-124,width,height};
      const boxes=[[0,0,1,1],[13,7,2,465],[0,477,480,3],[478,444,2,30],[0,0,480,480],[114,85,229,299]];
      for(const [i,[x,y,bw,bh]] of boxes.entries()){
        const place=['tr','tl','bl','br','keep','keep'][i];
        const initial=i===4?area:{...area,x:area.x+(i%2?width-680:0),
          width:Math.min(width,850),height:Math.min(641,height)};
        const {pet,dir,panel,route}=layout({area,box:{x,y,w:bw,h:bh},size:i%2?55:100,initial,place});
        const glass=scene(route);
        for(const r of [panel,glass,pet]){
          assert.ok(r.x>=area.x&&r.y>=area.y&&r.x+r.width<=area.x+width&&r.y+r.height<=area.y+height);
        }
        const end=route.end;
        assert.ok(dir<0?end.x+end.width/2<panel.x:end.x-end.width/2>panel.x+panel.width);
        if(place!=='keep')assert.equal(dir,place[1]==='r'?1:-1);
        let previous;
        for(let t=0;t<=duration;t+=4){
          const f=sample(route,t);
          if(previous){
            // No discontinuity at a phase boundary or at the highest point.
            assert.ok(Math.hypot(f.x-previous.x,f.y-previous.y)<42,'jump '+t);
          }
          previous=f;
          for(const u of [-f.width/2,f.width/2])for(const v of [-f.height,0]){
            const cx=f.x+Math.cos(f.rotation)*u-Math.sin(f.rotation)*v;
            const cy=f.y+Math.cos(f.rotation)*v+Math.sin(f.rotation)*u;
            assert.ok(cx>=glass.x&&cx<=glass.x+glass.width&&cy>=glass.y&&cy<=glass.y+glass.height);
          }
        }
        cases++;
      }
    }
  }
  assert.equal(cases,120);
});

test('stale zoom, invalid/empty alpha crops and impossible windows fail before any display',()=>{
  const area={x:0,y:0,width:1200,height:780};
  assert.throws(()=>stage({...area,width:320},area));
  const rect={x:90,y:40,width:480,height:480};
  for(const box of [null,{x:0,y:0,w:0,h:0},{x:0,y:0,w:481,h:1},{x:-1,y:2,w:1,h:1}]){
    assert.throws(()=>sourceRect({rect,box},area,1,area));
  }
  assert.throws(()=>sourceRect({rect,box:{x:0,y:0,w:1,h:1}},area,2,area));
});

test('two drawing layers survive restart and sharing, tampering never replaces or removes the original',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tidy-draw-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const projects=new DrawingProjects(dir);
  const sheet=createCanvas(480,480),g=sheet.getContext('2d');
  const paint=sheet.toDataURL('image/png');
  g.fillRect(226,70,1,1);
  const ink=sheet.toDataURL('image/png');
  const a=projects.write({paint,ink,extra:'x'});
  assert.equal(a.created,true);
  assert.deepEqual(new DrawingProjects(dir).read(a.key),{v:1,ink,paint});
  const b=projects.write({ink,paint});
  assert.equal(b.created,false);
  assert.equal(a.prefix,b.prefix);
  assert.notEqual(projects.write({ink:paint,paint:ink}).key,a.key);
  assert.equal(projects.release(a.key,{two:{project:a.key}}),false);
  assert.throws(()=>projects.read('../outside'));
  for(const bad of [0,ink.slice(0,80),createCanvas(1,1).toDataURL('image/png'),'file:///tmp/foo','data:image/png;base64,'+'0'.repeat(2e6)]){
    assert.throws(()=>projects.write({ink:bad,paint}));
  }
  fs.appendFileSync(projects.file(a.key),'edited');
  assert.throws(()=>projects.read(a.key));
  assert.throws(()=>projects.write({ink,paint}));
  assert.equal(projects.release(a.key,{}),false);
  assert.ok(fs.existsSync(projects.file(a.key)));
});
