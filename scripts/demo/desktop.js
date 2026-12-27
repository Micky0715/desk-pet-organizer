'use strict';
const {createCanvas,Path2D}=require('@napi-rs/canvas');
const W=1920,H=1080;
const ink='#253f3b',green='#24674f',paper='#fffdf6';
const TAU=Math.PI*2;
const clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
const mix=(a,b,t)=>a+(b-a)*t;
function text(ctx,value,x,y,size,color=ink,weight=500,align='left') {
  ctx.font=weight+' '+size+'px "Segoe UI", "Microsoft YaHei UI", sans-serif';
  ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';
  ctx.fillText(String(value),x,y);
}
function round(ctx,x,y,w,h,r,fill) {
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);
  if (fill) {ctx.fillStyle=fill;ctx.fill();}
}
function dot(ctx,x,y,r,fill) {
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=fill;ctx.fill();
}
function path(ctx,d,fill,stroke,width=2) {
  const p=new Path2D(d);
  if (fill) {ctx.fillStyle=fill;ctx.fill(p);}
  if (stroke) {ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke(p);}
}
function background(){
  const bg=createCanvas(W,H),g=bg.getContext('2d');
  function grade(y1,y2,a,b){
    const f=g.createLinearGradient(0,y1,0,y2);f.addColorStop(0,a);f.addColorStop(1,b);return f;
  }
  g.fillStyle=grade(0,700,'#a2d8d6','#fff2d5');g.fillRect(0,0,W,H);
  const haze=g.createRadialGradient(1425,283,80,1425,283,600);
  haze.addColorStop(0,'#ffe8ab');haze.addColorStop(1,'#fff4ce00');dot(g,1425,283,610,haze);
  dot(g,1425,283,145,'#fff5be');
  for (const [x,y,s] of [[490,241,1.36],[1302,404,1.4],[1657,202,.96],[106,405,.68],[955,173,.66]]) {
    g.save();g.translate(x,y);g.scale(s,s);
    path(g,'M-27 0Q-8 -5 0 -3Q0 -34 32 -27Q55 -86 110 -46Q126 -27 126 -20Q152 -28 168 -8L185 0Z','#fffdf2be');
    g.restore();
  }
  for(const [x,y,k] of [[1128,328,1],[1183,301,1.28],[1248,339,.82]]){
    g.save();g.translate(x,y);g.scale(k,k);path(g,'M-14 -6Q-6 -9 0 0Q5 -9 16 -9',null,'#6c938c',3);g.restore();
  }
  path(g,'M0 592Q382 278 817 552Q1180 707 1464 475Q1688 330 1920 433V1080H0Z','#a8cfbc');
  path(g,'M0 573Q515 832 1105 531Q1564 312 1920 675V1080H0Z',grade(503,701,'#8cc3ac','#c7dfb6'));
  function fir(x,y,k,color){
    g.save();g.translate(x,y);g.scale(k,k);
    path(g,'M0 -96L-15 -56L-9 -58L-24 -30L-16 -32L-30 -6Q-16 1 0 -1Q24 2 30 -6L17 -32L24 -30L9 -58L15 -56Z',color);g.restore();
  }
  for(let n=0;n<45;n++){
    const x=n*51+12,y=627-44*Math.sin(n*.27);
    fir(x,y,.18+(1+Math.cos(n*71))*.25,'#83b9a1');
  }
  g.fillStyle='#83b9a1';g.beginPath();g.moveTo(0,627);
  for(let i=0;i<=1920;i+=2)g.lineTo(i,622-44*Math.sin(i*.27/51));
  g.lineTo(W,H);g.lineTo(0,H);g.closePath();g.fill();
  path(g,'M0 492Q352 431 914 692Q1271 846 1920 654V1080H0Z',grade(570,893,'#7eb69c','#c6d7a0'));
  path(g,'M0 777Q630 568 1134 674Q1545 776 1920 479V1080H0Z',grade(638,1060,'#bbdba5','#79b698'));
  // A cabin, orchard and winding path. No wallpaper or system capture.
  for(const [x,y,k] of [[1709,605,1.2],[1738,591,.93],[1826,551,1.7],[1881,514,1.15],[122,747,1.4],[148,732,.7]])fir(x,y,k,'#458979');
  g.save();g.translate(1610,687);
  path(g,'M-68 0V-54L-35 -88L0 -54V0Z','#fde9cb');
  path(g,'M0 0V-54H76V0Z','#e9ba85');
  round(g,44,-107,12,35,1,'#cb7051');
  path(g,'M-76 -53L-35 -96H47L83 -52H0L-35 -88L-68 -51Z','#bd6548');
  round(g,-45,-34,18,34,3,'#5c7770');
  for(const x of [13,45])round(g,x,-36,19,19,2,'#fff1aa');
  g.restore();
  path(g,'M0 768Q413 630 826 824Q1143 969 1920 526V1080H0Z',grade(667,1020,'#98cd98','#57a58a'));
  path(g,'M1572 682Q1438 699 1630 710C1826 725 1700 842 1321 869Q967 899 1021 1076H730C657 892 1080 834 1299 823C1708 800 1726 750 1602 731Q1380 699 1572 682Z','#f8e5af');
  for(const [x,y,k] of [[15,968,2.3],[85,961,1.67],[146,981,1.36],[1775,841,1.52],[1821,837,2.17],[1881,804,1.5]])fir(x,y,k,'#327c68');
  path(g,'M0 885Q384 877 863 1080H0ZM1310 1080Q1687 780 1920 750V1080Z','#438e78');
  for(let n=0;n<88;n++){
    const x=15+(n*713)%1890,y=734+n*107%320;
    if(x>580&&x<1670)continue;
    const k=(y-665)/362;
    g.save();g.translate(x,y);g.scale(k,k);g.rotate(.6*Math.cos(n*2));
    path(g,'M0 0Q-3 10 4 24',null,'#458a68',3);
    for(let i=0;i<5;i++){g.rotate(TAU/5);dot(g,0,6,4.7,n%4?'#fff8de':'#ffc976');}
    dot(g,0,0,3.7,'#e3aa49');g.restore();
  }
  taskbar(g);return bg;
}
function icon(g,entry,x,y,s=1,label=true) {
  g.save();g.translate(x,y);g.scale(s,s);
  g.shadowColor='rgba(48,68,60,.17)';g.shadowBlur=5;g.shadowOffsetY=3;
  if(entry.kind==='bin'){
    path(g,'M-23 8H23L18 53Q17 57 12 57H-12Q-17 57 -18 53Z','#f4fcffbb','#839da0',2);
    g.shadowColor='transparent';
    round(g,-25,4,50,8,4,'#f5ffff');
    path(g,'M-11 35L-2 22L7 24L4 27L-1 26L-7 36L-4 37L-9 40L-15 34ZM6 24L14 38L10 43L9 40L-2 40L-2 44L-9 38L-2 34V36H8L2 27Z','#2e9ac2');
  }else if(entry.kind==='app'){
    if(entry.name.startsWith('画图')){
      dot(g,-1,29,27,'#f5d3a6');
      ['#ee6d4f','#edba23','#239972','#4c9ee1'].forEach((c,i)=>dot(g,-18*Math.cos(i),29-18*Math.sin(i),5,c));
      path(g,'M-12 49L17 17Q26 9 23 20L-5 53Z','#337583');
      dot(g,-5,30,5,'#b6d7c0');
    }else{
      round(g,-20,3,43,54,5,'#45a9d6');round(g,-18,12,39,42,2,'#ffffff');
      for(let i=0;i<5;i++){round(g,-14,17+i*7,28,2,1,'#a9c4ce');round(g,-13+7*i,1,4,9,2,'#2e5873');}
    }
    if(label){
      round(g,-29,39,18,18,2,'#fff');path(g,'M-27 53L-23 45L-25 43H-15V52L-18 49Z','#2166a4');
    }
  }else if(entry.kind==='folder') {
    path(g,'M-33 10Q-33 5 -27 5H-9L-2 12H28Q33 12 33 18V49Q33 54 28 54H-28Q-33 54 -33 49Z','#d8932b');
    g.shadowColor='transparent';
    round(g,-30,14,60,34,3,'#fffbeb');
    path(g,'M-34 22L-10 22L-4 18H34L32 51Q32 56 27 56H-27Q-32 56 -32 52Z','#ffce5e','#e8a53c',1);
    path(g,'M-31 25H-10L-4 21H31',null,'#ffe99e',2);
  } else {
    const ext=entry.name.split('.').at(-1).toLowerCase();
    const [name,color]=({png:['','#448692'],jpg:['','#448692'],xlsx:['X','#268160'],csv:['C','#40936f'],pdf:['PDF','#ce614c'],md:['M','#677b91'],docx:['W','#436fb5'],txt:['','#8e9a94']})[ext]||['','#7a9083'];
    path(g,'M-21 2Q-21 0 -18 0H8L23 15V55Q23 58 20 58H-18Q-21 58 -21 55Z','#fffefb','#9fb1aa',1);
    g.shadowColor='transparent';
    path(g,'M8 0V15H23Z','#d9e5e2');
    for (let i=0;i<4;i++) round(g,-13,21+i*8,28-(i===3?10:0),2,1,'#a8babb');
    if (name) {
      round(g,-30,21,name==='PDF'?42:32,30,4,color);
      text(g,name,name==='PDF'?-9:-14,36,name==='PDF'?14:21,'white',700,'center');
    } else if(ext==='png'||ext==='jpg') {
      round(g,-30,19,46,32,3,'#a3d5e4');dot(g,4,26,4,'#fff0ac');
      path(g,'M-29 48L-16 29L-6 39L3 35L15 50H-29Z','#5c9779');
    }
  }
  if(label) {
    g.font='500 16px "Segoe UI", "Microsoft YaHei UI"';
    // Keep suffixes whole and prefer line breaks near separators.
    const width=s=>g.measureText(s).width;
    const name=entry.name.replace(/\.lnk$/i,'');
    const letters=Array.from(name);
    const lines=[name];
    if (width(name)>89) {
      let best=Infinity;
      for (let i=1;i<letters.length;i++) {
        const a=letters.slice(0,i).join(''), b=letters.slice(i).join('');
        if (width(a)>89) break;
        if (/\.[^.]+$/.test(a)||b.startsWith('.')) continue;
        const cost=Math.abs(width(a)-width(b))+(/[-_ ]$/.test(a)?0:24)+Math.max(width(b)-89,0)*6;
        if (cost<best) { best=cost; lines.splice(0,lines.length,a.trim(),b.trim()); }
      }
      if (width(lines.at(-1))>89) {
        let tail=Array.from(lines.pop());
        while(tail.length&&width(tail.join('')+'…')>89) tail.pop();
        lines.push(tail.join('')+'…');
      }
    }
    for(let n=0;n<Math.min(lines.length,2);n++) {
      const caption=lines[n];
      g.lineWidth=3.5;g.strokeStyle='#f6fcf4c0';g.textAlign='center';g.textBaseline='middle';
      g.strokeText(caption,0,72+n*19);
      text(g,caption,0,72+n*19,16,'#233d37',500,'center');
    }
  }
  g.restore();
}
function taskbar(g){
  g.fillStyle='#f3f8f6f5';g.fillRect(0,1010,W,70);
  g.fillStyle='#ffffffdd';g.fillRect(0,1010,W,1);
  dot(g,43,1042,14,'#f7bd51');dot(g,54,1048,9,'#bedde9');dot(g,62,1051,7,'#a4cddf');
  text(g,'22°C',83,1044,19,ink,600);text(g,'晴朗',144,1044,17);
  for(let i=0;i<4;i++)round(g,643+(i%2)*18,1029+Math.floor(i/2)*18,16,16,.6,'#1484e3');
  round(g,701,1022,249,44,23,'#ffffffee');
  g.lineWidth=2;g.strokeStyle=ink;g.beginPath();g.arc(727,1042,9,0,TAU);g.stroke();
  path(g,'M734 1049L740 1055',null,ink,2);
  text(g,'搜索',755,1044,17,'#54706c');
  for(const [i,kind] of ['folder','app','app'].entries())icon(g,{kind,name:i===2?'画图.lnk':'记事本.lnk'},991+i*62,1027,.56,false);
  round(g,1150,1021,51,48,9,'#fff');
  const actor=require('../../src/renderer/pet/actor');
  actor.drawActor(g,{x:1175,y:1062,size:41,pose:actor.pose('IDLE',210)});
  round(g,1165,1067,20,4,2,green);
  path(g,'M1594 1048L1601 1041L1608 1048',null,ink,2.4);
  text(g,'中',1637,1044,18);
  for(const r of [6,12,18]){g.beginPath();g.arc(1694,1053,r,Math.PI*1.24,Math.PI*1.76);g.stroke();}
  dot(g,1694,1052,2.2,ink);
  path(g,'M1718 1040H1723L1729 1034V1054L1723 1049H1718ZM1734 1038Q1742 1045 1734 1050',ink,ink,1.8);
  round(g,1755,1037,26,14,3,ink);round(g,1757,1039,22,10,1,'#fff');round(g,1758,1040,17,8,1,ink);
  text(g,'14:26',1889,1033,17,ink,500,'right');
  text(g,'2026/04/18',1889,1055,16,ink,500,'right');
}
function stamp(g){
  g.save();
  round(g,1598,24,294,51,25,'#164a40e8');
  text(g,'模拟桌面',1620,49,21,'#fff9e7',650);
  dot(g,1721,50,2.8,'#a4d7b9');
  text(g,'SIMULATED',1737,49,21,'#dbf7ea',600);
  g.restore();
}
function point(item){
  const p=require('./space').center(item);return {x:p.x,y:p.y-27};
}
function desktop(g,bg,items,previous,t=1){
  g.drawImage(bg,0,0);
  for(const item of items){
    const p=point(item),old=previous?.find(i=>item.name===i.name);
    const a=old?point(old):p,k=ease(t);
    icon(g,item,mix(a.x,p.x,k),mix(a.y,p.y,k),old||!previous?1:.7+.3*k);
  }
}
function cursor(g,p,click=false) {
  if (!p) return;
  g.save();g.translate(p.x,p.y);
  if (click) {dot(g,0,0,24,'#ed974c50');g.lineWidth=3;g.strokeStyle='#ed974c';g.stroke();}
  g.shadowColor='#0c241f66';g.shadowBlur=4;g.shadowOffsetY=2;
  path(g,'M0 0V34L9 25L17 42L24 39L16 22H30Z','#203530','white',2.6);
  g.restore();
}
module.exports={W,H,ink,green,paper,clamp,ease,mix,text,round,dot,path,background,icon,point,desktop,stamp,cursor};
