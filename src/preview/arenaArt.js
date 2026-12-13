// Standalone stills for the arena art review. Coordinates use a 900-unit-high frame.
import { mulberry32 } from '../core/rng.js';
import { BattleRenderer } from '../render/renderer.js';
import { paintStardust, plateHull, plateLine as line, gleam } from '../render/stillBackdrop.js';
import { codaGlow as glow } from '../render/wreckage.js';

import { arenaProbe, paintArenaScene } from '../render/arena.js';

const sprites = new BattleRenderer().shipSprites;
const hulls = sprites.map((s,i) => plateHull(s.normal, i));
const tau = 2 * Math.PI;
function ramp(g,x,y,u,v,...colors) {
  const m = g.createLinearGradient(x,y,u,v);
  colors.forEach((c,i) => m.addColorStop(i / (colors.length - 1), c));
  return m;
}
function shape(g, points, color) {
  g.beginPath();
  for (const p of points) g.lineTo(...p);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}
function flare(g, x, y, r, tint) {
  glow(g,x,y,r,tint+'fa',tint+'38');
  glow(g,x,y,r*.19,'#fff','#fff4dddf');
  gleam(g,x,y,r*1.7,tint);
}
function ship(g, i, x, y, length, angle, light = true) {
  g.save();
  g.translate(x,y);
  g.rotate(angle);
  g.drawImage(hulls[i],-.5*length,-.2125*length,length,.425*length);
  if (light) flare(g,-.38*length,0,length*.18,'#bbdcff');
  g.restore();
}
function farFleet(g, r, w, y, slope) {
  g.save();
  g.translate(w,y);
  g.rotate(slope);
  for (let i=0; i<170; i++) {
    const x = -r()*w*.6, dy = (r()+r()-1)*155;
    const d = 1-r()*.76;
    g.globalAlpha = .3 + d*.6;
    ship(g,i%3,x,dy,3 + d**4*27,Math.PI+.08);
  }
  g.restore();
}

function mirror(g, x, y, length, angle) {
  g.save();
  g.translate(x,y);
  g.rotate(angle);
  g.drawImage(arenaProbe(hulls),0,-length*.175,length,length*.35);
  g.restore();
}

// Backlit escorts, foreshortened along the camera axis.
function escort(g,r,x,y,s,roll) {
  g.save();
  g.translate(x,y); g.rotate(roll); g.scale(s,s);
  for (const side of [1,-1]) {
    g.save();
    g.scale(side,1);
    const edge = [[0,-37],[25,-35],[36,-28],[91,-22],[139,-7],[117,0],[67,10],[40,27],[15,29],[0,29]];
    shape(g,edge,ramp(g,0,-36,0,20,'#4e4943','#0c0f14','#030408','#050609'));
    for (let k=0;k<50;k++) {
      const a = r()*95, b = -29+a*.18;
      g.fillStyle = k%3 ? '#07080c' : '#27282c';
      g.fillRect(a,b,1+r()*7,2+r()*9);
      if (k%6===0) line(g,a,b,a,b-r()*14,'#101013',.9);
    }
    for (let k=1;k<5;k++) line(g,...edge[k-1],...edge[k],'#ffdfaa',1.1);
    for (let i=0;i<64;i++) {
      g.fillStyle = i%6 ? '#c4c8d1aa' : '#ffd396';
      g.fillRect(11+r()*72,-16+r()*17,1.5,.9);
    }
    for(const [a,b,d] of [[15,5,10],[39,1,6],[57,-2,4]]) {
      g.beginPath(); g.arc(a,b,d*1.55,0,tau);
      g.fillStyle='#020307'; g.fill();
      g.strokeStyle='#554a40'; g.lineWidth=1.7; g.stroke();
      flare(g,a,b,d*6,'#f7ba77');
      g.beginPath(); g.arc(a,b,d*.74,0,tau); g.fillStyle='#fffdf3'; g.fill();
    }
    g.restore();
  }
  g.restore();
}

function suns(g,r,w,m) {
  const ridge = x => 437+76*Math.sin(x/w*4.8+.68)-.085*(x-w*.5);
  for(let i=0;i<320;i++) {
    const x=r()*w;
    glow(g,x,ridge(x)+(r()+r()-1)*120,24+r()*205,i%4?'#f0b36b12':'#97c4ff24');
  }
  g.save(); g.globalCompositeOperation='lighter';
  for(let i=0;i<2000;i++) {
    const x=r()*w, z=r()**4;
    const y=ridge(x)+(r()+r()-1)*(80+z*310);
    const size=.55+z*r()**2*4;
    const tint=i%6 ? '#ffc284' : '#c9deff';
    glow(g,x,y,size*7,tint,tint+'4c');
    glow(g,x,y,size*1.4,'#fff','#fff3cc');
    if(size>2) gleam(g,x,y,size*8,tint);
  }
  g.restore();
  // Separate the near squadrons from the distant points of light.
  for (let n=0; n<75; n++) {
    const x=r()*w, y=ridge(x)+(r()+r()-1)*230;
    const scale=.013+r()**3*.081;
    escort(g,r,x,y,scale,-.13);
    glow(g,x,y,scale*175,'#ffd192ae','#ffc5822a');
  }
  for(let i=0;i<18;i++){
    const x=r()*w;
    escort(g,r,x,ridge(x)+65+r()*101,.045+r()**3*.21,-.11);
  }
  escort(g,r,m*.74,336,m/1200,-.11);
  escort(g,r,m*.23,387,m/1750,-.11);
  escort(g,r,w-m*.76,204,m/1300,-.11);
  escort(g,r,m*.38,687,m/290,-.15);
  escort(g,r,w-m*.57,523,m/530,-.17);
  escort(g,r,w-m*.84,592,m/1120,-.14);
  glow(g,m*.13,626,410,'#ffd09839','#d9935110');
}

// Layer armor, panel seams, recessed lights and trusses on a steeply receding hull.
function flagship(g,r,x,y,length,angle) {
  g.save();
  g.translate(x,y); g.rotate(angle); g.scale(length/1200,length/1200);
  const edge = [[-50,-238],[267,-195],[344,-159],[570,-120],[659,-94],[820,-79],[968,-43],[1173,-11],[1200,-3],[1150,5],[914,39],[778,74],[644,78],[556,113],[253,186],[-50,226]];
  shape(g,edge,ramp(g,0,-180,0,193,'#8d9ba5','#142032','#03060c','#141f29','#020407'));
  g.save(); g.clip();
  // Map each longitudinal detail onto the converging decks.
  const h = (u,v) => (1210-u)*v;
  function strip(a,b,v,d,color) {
    shape(g,[[a,h(a,v)],[b,h(b,v)],[b,h(b,v+d)],[a,h(a,v+d)]],color);
  }
  for (let i=0; i<67; i++) {
    const v=-.199+i*.006;
    const rim = v<-.125;
    strip(0,1200,v,.0054,rim?'#a0b6c269':i%4?'#1b27356c':'#080911d9');
    for(let u=0;u<1160;) {
      const end=u+(1210-u)*(.015+r()*.17);
      const col=r()<.33?'#02070ec4':rim?'#d0e8ff81':'#48586a65';
      strip(u,end,v,.001+r()*.005,col);
      u=end+1;
    }
  }
  for(const v of [-.17,-.106,-.092,-.05,.017,.099,.124]){
    strip(0,1200,v,.012,'#03050a');
    strip(0,1200,v-.002,.002,v<-.1?'#dbfaff':'#899fae');
    for(let u=0;u<1150;){
      const z = (1210-u)/1200;
      strip(u,u+z*8,v,.012,'#263343');
      if(r()>.58) strip(u,u+z*5,v+.004,.0025,r()>.5?'#ffe0a0':'#b3ebff');
      u+=z*14;
    }
  }
  for(let i=0;i<3200;i++) {
    const u=r()*1140, v=r()*.32-.16;
    strip(u,u+(1210-u)*r()**3*.036,v,.0016,i%15?'#020509b0':'#a1c5dc9e');
  }
  for(let j=0;j<12;j++){
    const u=80+j*77, v=-.066+r()*.076, z=1-u/1200;
    for(let i=0;i<22;i++) {
      const px=u+i*5*z;
      g.fillStyle=i%4?'#f4c289':'#fff2d9';
      if(r()>.25)g.fillRect(px,h(px,v),2.8*z,1.8*z);
    }
    if(j%3===0) flare(g,u,h(u,v),12*z,'#ffaf78');
  }
  g.save();g.translate(488,h(488,.047));g.rotate(-.04);
  g.fillStyle='#0e141a';
  g.fillRect(-9,-48,124,59);
  g.font='bold 46px monospace';g.fillStyle='#b4c3ccad';g.fillText('0 1',6,-4);
  for(let i=0;i<5;i++) g.fillRect(90,-45+8*i,15,4);
  g.restore();
  g.restore();
  for(let i=1;i<=8;i++) line(g,...edge[i-1],...edge[i],'#c5e3ff',1.8);
  for (const [u,v] of [[344,-159],[659,-94],[968,-43]]) {
    const z=(1210-u)/1200;
    for(let i=0;i<18;i++) {
      const a=u+r()*65*z;
      line(g,a,v+11*z,a+22*z,v-r()**2*55*z,'#607d93',.8+r()*2*z);
    }
    glow(g,u,v,z*126,'#a2d8ff7b','#6bb8ff29');
  }
  g.restore();
}

function review(g,r,w,m) {
  glow(g,0,216,840,'#b7deff88','#5d92c77d');
  glow(g,w,638,660,'#375c9852','#294e722d');
  for(let i=0;i<12;i++) {
    const z=1-i/13;
    ship(g,i%3,w*.84-z*w*.5,56+44*z+56*(i%2),z**2*146+15,-.34);
  }
  ship(g,2,m*.68,190,178,-1.04);
  ship(g,0,m*.43,169,120,-1.04);
  ship(g,1,m*.26,149,82,-1.04);
  const a=-1.31, l=920;
  flagship(g,r,m*.72-Math.cos(a)*l,282-Math.sin(a)*l,l,a);
  const x=w-m*.45;
  glow(g,x,390,128,'#99bbdd5a','#517ba329');
  mirror(g,x,390,67,-.37);
  flare(g,x+2,387,26,'#daecff');
}

function eclipse(g,r,w,m) {
  const R = Math.min(403,m*.9), x = m*.93-R, y=453;
  const a = -.64, sx=x+Math.cos(a)*R, sy=y+Math.sin(a)*R;
  const corona = g.createRadialGradient(x,y,R-2,x,y,R*1.85);
  for(const [k,c] of [[0,'#fffbed'],[.012,'#ffbc69'],[.05,'#f7823582'],[.17,'#bd552644'],[.5,'#71392523'],[1,'#340f0300']]) corona.addColorStop(k,c);
  g.fillStyle=corona; g.fillRect(0,0,w,900);
  g.save();
  g.translate(x,y);
  g.globalCompositeOperation='lighter';
  for(let i=0;i<3800;i++){
    const t=r()*tau;
    const coronaHeight=(.03+r()**4*.23)*R*(.7+.22*Math.sin(t*17)+.34*Math.cos(t*7)+.13*Math.sin(t*82));
    const u=Math.cos(t), v=Math.sin(t);
    line(g,u*R,v*R,u*(R+coronaHeight),v*(R+coronaHeight),'#ffbe7307',r()**2*4+.25);
    if(i%7===0) glow(g,u*R,v*R,1+r()**5*32,'#ff995644');
  }
  g.restore();
  const planet=g.createRadialGradient(x,y,0,x,y,R);
  for(const [k,c] of [[0,'#010205'],[.88,'#050508'],[.985,'#1e1414'],[.995,'#773e25'],[1,'#ffdda2']]) planet.addColorStop(k,c);
  g.beginPath();g.arc(x,y,R,0,tau);g.fillStyle=planet;g.fill();
  g.strokeStyle='#fff4d1';g.lineWidth=1.65;g.stroke();
  g.save();g.globalCompositeOperation='lighter';
  glow(g,sx,sy,R*1.6,'#ffc281e3','#e28a422f');
  flare(g,sx,sy,R*.57,'#ffb363');
  flare(g,sx,sy,R*.16,'#fff1cb');
  g.save(); g.translate(sx,sy); g.scale(1,.18);
  gleam(g,0,0,w*.52,'#ffab64');
  g.restore();
  g.restore();
  const px=x+R*.80;
  mirror(g,px,y+R*.18,R*.59,2.57);
  flare(g,px-R*.02,y+R*.15,R*.052,'#ffd29a');
  farFleet(g,r,w,570,.34);
  for(const [dx,dy,s] of [[.37,0,113],[.74,-43,72],[.2,92,62]]) ship(g,0,w-m*dx,540+dy,s,Math.PI+.35);
}

export function paint(canvas, scene) {
  if (scene === 'A') {
    if (canvas.dataset.scene !== 'A') canvas.width = 0;
    paintArenaScene(canvas, sprites);
    return;
  }
  const ratio=Math.min(devicePixelRatio,2,4096/innerWidth,4096/innerHeight);
  canvas.width=Math.round(innerWidth*ratio);canvas.height=Math.round(innerHeight*ratio);
  const g=canvas.getContext('2d');
  const w=innerWidth*900/innerHeight;
  const m=innerWidth<1030 ? w*.36 : Math.min(w*.29, Math.max(w*.136, (innerWidth-880)*450/innerHeight));
  // The sky is shared with the manual and the archive. Change its exposure for each shot.
  g.scale(canvas.width/innerWidth,canvas.height/innerHeight);
  paintStardust(g,innerWidth,innerHeight,334, .52, -.22);
  g.setTransform(canvas.width/w,0,0,canvas.height/900,0,0);
  g.fillStyle={B:'#0704039e',C:'#03102236',D:'#0101048c'}[scene];
  g.fillRect(0,0,w,900);
  ({B:suns,C:review,D:eclipse})[scene](g,mulberry32(125),w,m);
  g.fillStyle=ramp(g,0,0,0,900,'#02030668','#01030500','#01030500','#02040700','#010205aa');
  g.fillRect(0,0,w,900);
}
