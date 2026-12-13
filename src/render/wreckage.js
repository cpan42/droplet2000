// A separate visual stream: visiting About must not advance the spectator match.
import { mulberry32 } from '../core/rng.js';

export function codaGlow(g, x, y, r, color, falloff) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  if (falloff) grad.addColorStop(0.28, falloff);
  grad.addColorStop(1, 'transparent');
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

// Render a tilted gas giant once, in sphere coordinates. Turbulent bands
// follow latitude, winding around an elliptical vortex in the southern belt.
function paintJupiter(g, cx, cy, radius) {
  const random = mulberry32(1999);
  const lattice = Float32Array.from({ length: 65536 }, () => random() - 0.5);
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y);
    const u = x - i, v = y - j;
    const a = u*u*(3-2*u), b = v*v*(3-2*v);
    const k = (i + 256*j) & 65535;
    return (lattice[k]*(1-a) + lattice[(k+1)&65535]*a)*(1-b)
      + (lattice[(k+256)&65535]*(1-a) + lattice[(k+257)&65535]*a)*b;
  }
  const disk = document.createElement('canvas');
  const size = disk.width = disk.height = Math.min(1080, Math.ceil(radius * 2.4));
  const d = disk.getContext('2d');
  const pixels = d.createImageData(size, size);
  const data = pixels.data;
  for (let j = 0; j < size; j++) {
    const y = (2*j+1)/size - 1;
    for (let i = 0; i < size; i++) {
      const x = (2*i+1)/size - 1;
      const depth = 1 - x*x - y*y;
      if (depth < 0) continue;
      const z = Math.sqrt(depth);
      const sun = x*0.9 - y*0.436;
      const light = Math.max(0, sun - z*0.67);
      const rim = Math.pow(1-z, 7) * Math.max(0, sun);
      const k = 4*(i + size*j);
      const ambient = 1 + Math.max(0, sun) * 3;
      let value = 0, rust = 0;
      if (light > 0 || sun > -0.16) {
        let u = x*0.957 - y*0.29;
        let v = x*0.29 + y*0.957 + z*0.12;
        const dx = (u-.69)*6.7, dy = (v-.34)*16;
        const storm = dx*dx + dy*dy;
        if (storm < 6) {
          const a = 3.8 * Math.exp(-storm*.85);
          u = .69 + (dx*Math.cos(a) - dy*Math.sin(a))/6.7;
          v = .34 + (dy*Math.cos(a) + dx*Math.sin(a))/16;
        }
        const eddy = noise(u*16,v*28)*0.023 + noise(u*38,v*64)*0.012;
        v += eddy + 0.014*noise(u*6, v*12) + .003*noise(u*144,v*160);
        v += .005*noise(u*65, v*82) + .0015*noise(u*322, v*288);
        const belt = noise(0,v*17) + noise(100,v*38)*.6 + Math.sin(v*32)*.18;
        const wisp = noise(u*4,v*96) + noise(u*12,v*215)*.58 + noise(u*39,v*420)*.38
          + noise(u*140, v*600)*.24;
        rust = Math.max(0, Math.min(1, 0.39 + belt*.78 + wisp*.24 + .52*Math.exp(-storm*1.35)));
        value = (1 - rust*.54 + wisp*.21 + (random()-.5)*.052)
          * (Math.pow(light, .82) + .033*Math.max(0, sun));
      }
      data[k]   = 5 + ambient + 236*value + rim*194;
      data[k+1] = 7 + ambient + (201-79*rust)*value + rim*163;
      data[k+2] = 11 + ambient + (165-96*rust)*value + rim*134;
      data[k+3] = 255;
    }
  }
  d.putImageData(pixels, 0, 0);
  const halo = g.createRadialGradient(cx,cy,radius,cx,cy,radius*1.16);
  halo.addColorStop(0, '#f5bb8230');
  halo.addColorStop(.09, '#cd8b5a0e');
  halo.addColorStop(1, 'transparent');
  g.fillStyle = halo;
  g.fillRect(cx-radius*1.16, cy-radius*1.16, radius*2.32, radius*2.32);
  g.drawImage(disk, cx-radius, cy-radius, radius*2, radius*2);
  const sx = cx + radius*.9, sy = cy - radius*.436;
  g.save();
  g.globalCompositeOperation = 'lighter';
  codaGlow(g, sx, sy, radius*.59, '#ffcb8fa6', '#fc996432');
  codaGlow(g, sx, sy, radius*.15, '#fffaed', '#ffca765c');
  codaGlow(g, sx, sy, radius*.042, '#ffffff', '#ffeaccde');
  g.translate(sx, sy);
  g.scale(1,.009);
  codaGlow(g, 0, 0, radius*.52, '#ffe4c0dd', '#ffdca13b');
  g.restore();
}

export function paintStarfield(g, width, height, w, h) {
  const random = mulberry32(42);
  g.fillStyle = '#04060a';
  g.fillRect(0, 0, width, height);
  codaGlow(g, .65*w, .36*h, .64*w, '#263342', '#141d29');
  for (let n = 0; n < 170; n++) {
    const u = random();
    codaGlow(g, u*w, (.75 - u*.55 + (random()-.5)*.28)*h, (.03+random()*.20)*w,
      n % 3 ? '#b3a29908' : '#6580a00c');
  }
  for (let i = 0; i < width*height / 430; i++) {
    const x = random()*width, y = random()*height;
    const b = random()**5;
    if (b > .975) codaGlow(g, x, y, 5, '#d9eeff80');
    g.fillStyle = i % 4 ? '#d6e8ff' : '#ffe1bb';
    g.globalAlpha = .14 + b*.82;
    g.fillRect(x, y, .55+b*.88, .55+b*.88);
    g.globalAlpha = 1;
  }
}

function paintSky(g, width, height, w, h) {
  paintStarfield(g, width, height, w, h);
  paintJupiter(g, .16*w, .398*h, Math.min(.46*w, .52*h));
  // A moon catches the same low sun on its left limb.
  const mx = .807*w, my = .225*h, r = Math.min(w,h)*.038;
  codaGlow(g, mx-r*.8, my-r*.45, r*1.55, '#e5b99935');
  const moon = g.createRadialGradient(mx+r*.33,my+r*.1,r*.66,mx+r*.33,my+r*.1,r*1.37);
  moon.addColorStop(0, '#070b11');
  moon.addColorStop(.76, '#11151c');
  moon.addColorStop(.96, '#857567');
  moon.addColorStop(1, '#fff4cf');
  g.fillStyle = moon;
  g.beginPath();
  g.arc(mx,my,r,0,Math.PI*2);
  g.fill();
}

// Close-up of the Asian fleet's split hull. Bake the plating, exposed ribs
// and fractures at double resolution. The two spars rotate independently.
function brokenSpar(side) {
  const random = mulberry32(297 + side);
  const part = document.createElement('canvas');
  part.width = 640;
  part.height = 240;
  const g = part.getContext('2d');
  g.scale(2,2);
  g.translate(160,60);
  const edge = side === 1 ? 63 : 107;
  const seam = [[edge,-21]];
  for (let i = 0; i < 18; i++) seam.push([edge-30*random()+11*random(), -19 + i*2.25]);
  const line = (points, color, width = 1) => {
    g.beginPath();
    for (const [x,y] of points) g.lineTo(x,y);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  };
  // Engine sockets and the torn inner skeleton.
  for (let i = 0; i < 26; i++) {
    const y = random()*32-16;
    const x = edge + random()**3*50 - 7;
    line([[edge-45,y],[x-9,y],[x,y+random()*24-12]], '#0a0b0f', 3.3);
    line([[edge-45,y-1],[x-6,y-1]], i%3 ? '#704131' : '#c56237', .65);
  }
  for (let i = 0; i < 2; i++) {
    const y = -21 + i*20;
    const metal = g.createLinearGradient(0,y,0,y+18);
    metal.addColorStop(0,'#cdb798');
    metal.addColorStop(.19,'#45464a');
    metal.addColorStop(.54,'#14171e');
    metal.addColorStop(1,'#06070a');
    g.fillStyle = metal;
    g.fillRect(-144,y,62,18);
    for (let k = 0; k < 4; k++) {
      g.fillStyle = '#090a0bbd';
      g.fillRect(-142+k*6,y,3,18);
    }
  }
  const outline = [[-128, -18], [-102,-33], [-19,-31], ...seam, [-88,28], [-127,15]];
  g.save();
  g.translate(-3, 8);
  line(outline, '#090b10', 1.2);
  g.fillStyle = '#08090b';
  g.fill();
  g.restore();
  g.save();
  line(outline,'#9b826e',.9);
  g.clip();
  const plate = g.createLinearGradient(0,-34,0,28);
  for (const [k,c] of [[0,'#e2ceb1'],[.13,'#8a8171'],[.15,'#343336'],[.5,'#181c20'],[.84,'#0c0d11'],[1,'#26272c']]) plate.addColorStop(k,c);
  g.fillStyle = plate;
  g.fillRect(-145,-35,290,65);
  for (let i = 0; i < 360; i++) {
    const x = random()*255-130, y = random()*60-32;
    const w = 2+random()*28, h = 1+random()*6;
    g.fillStyle = i%3 ? '#03070d5f' : '#ada39830';
    g.fillRect(x,y,w,h);
    g.fillStyle = i%5 ? '#060911a0' : '#f6d7bb80';
    g.fillRect(x,y,w,.65);
  }
  for (const y of [-17, 10]) {
    line([[-115,y],[edge-18,y]], '#08090b', 5);
    line([[-115,y-2],[edge-18,y-2]], '#6c675e', .85);
    line([[-91,y],[side*10,y]], '#b18b5d', 1.6);
    for (let i = 0; i < 9; i++) g.fillRect(-109+i*3, y, 1, 6);
  }
  line([[-122,-21],[-101,-33],[-19,-31],[edge,-21]], '#ffefd5', 2);
  g.globalCompositeOperation = 'lighter';
  codaGlow(g, edge-4, -3, 97, '#fb4d0ac4', '#c4280270');
  for (let i = 0; i < 14; i++) {
    const [x,y] = seam[1 + Math.floor(random()*16)];
    const path = [[x,y]];
    for (let j = 1; j < 7; j++) path.push([x-j*(2+i*.39), y+random()*13-6]);
    line(path,'#ed36084a',1.6);
    line(path.slice(0, 4),'#ff6f31',.8);
  }
  g.restore();
  // Shadowed vents and raised armour on the surviving end.
  for (let i = 0; i < 10; i++) {
    g.fillStyle = '#07080d';
    g.fillRect(-104+4*i, -7, 3, 12);
    g.fillStyle = '#72614e';
    g.fillRect(-104+4*i, -7, 1, 10);
  }
  line([[-113,-24],[-74,-24],[-48,-21],[-8,-21]],'#bda887',1.2);
  line(seam,'#af1b0d',4);
  line(seam,'#ff6823',1.8);
  for (let i = 1; i < seam.length; i+=3) line(seam.slice(i-1,i+1), '#ffebad',1.3);
  return part;
}

export function debrisField() {
  const random = mulberry32(2000);
  return Array.from({ length: 380 }, (_, i) => {
    const u = random();
    const wide = i % 4 === 0;
    // The densest stream follows the break, with a thinner, nearer cross-stream.
    const y = wide ? random() : .81 - .58*u + (random()+random()-1)*.26;
    return {
      x: u, y,
      size: 1.2 + random()**4 * (wide ? 38 : 18),
      speed: .0004 + .0012*random(), spin: (random()-.5)*.66, angle: random()*6.28,
      hot: random() < (wide ? .12 : .28), ship: i % 19 === 0 ? i % 3 : -1,
    };
  }).sort((a,b) => a.size-b.size);
}

export function drawShard(g, f, time, x, y, width, sprites) {
  const spin = f.angle + time*f.spin;
  const face = Math.cos(spin);
  const size = f.size*width/1000;
  g.translate(x,y);
  g.rotate(f.angle + time*f.spin*.46);
  if (f.hot) {
    g.globalCompositeOperation = 'lighter';
    codaGlow(g, 0, 0, 2+size*1.5, '#ff54118a', '#e7330b29');
    g.globalCompositeOperation = 'source-over';
  }
  if (f.ship >= 0) {
    const sprite = sprites[f.ship][f.hot ? 'redHot' : 'abandoned'];
    const span = Math.max(29*width/1000,size*2.5)/80;
    g.scale(span, span*(.71+face*.26));
    g.drawImage(sprite, 72, 8, 84, 52, -42, -26, 84, 52);
  } else if (size < 3) {
    g.fillStyle = f.hot ? '#ff9f52' : face > 0 ? '#afa599' : '#494951';
    g.fillRect(-size*.5,0,size,1);
  } else {
    // Two adjoining faces of a tumbling sliver of armour.
    const w = size*.5, h = w*(.08+.48*Math.abs(face));
    g.fillStyle = f.hot ? '#6d2112' : face > 0 ? '#202128' : '#090b10';
    g.beginPath();
    g.moveTo(-w,0);
    g.lineTo(-.56*w, -h);
    g.lineTo(w, -.43*h);
    g.lineTo(w*.6,h);
    g.lineTo(-w*.85,h*.42);
    g.fill();
    g.fillStyle = f.hot ? '#ff6b29' : face > .62 ? '#ccb89c' : '#65605d';
    g.beginPath();
    g.moveTo(-w,0);
    g.lineTo(-.56*w,-h);
    g.lineTo(w,-.43*h);
    g.lineTo(-.48*w,-h*.57);
    g.fill();
  }
}

export class WreckageScene {
  constructor(canvas, sprites) {
    this.canvas = canvas;
    this.sprites = sprites;
  }

  release() {
    this.canvas.width = this.canvas.height = 0;
    this.sky = this.spars = this.debris = null;
  }

  draw(time) {
    const canvas = this.canvas;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const portrait = width <= height || (width <= 570 && height > 520);
    const w = portrait ? width*1.09 : width*.68;
    const h = portrait ? height*.42 : height;
    const ratio = Math.min(window.devicePixelRatio, 1.75, Math.sqrt(3500000/(width*height)));
    const pw = Math.round(width*ratio), ph = Math.round(height*ratio);
    if (!this.sky || canvas.width !== pw || canvas.height !== ph) {
      const sky = this.sky = document.createElement('canvas');
      canvas.width = sky.width = pw;
      canvas.height = sky.height = ph;
      const bg = sky.getContext('2d', { alpha: false });
      bg.scale(ratio,ratio);
      paintSky(bg, width,height,w,h);
      this.spars = [brokenSpar(-1), brokenSpar(1)];
      this.debris = debrisField();
    }
    const g = canvas.getContext('2d', { alpha: false });
    // Two camera passes per 72-second score. Only the camera runs at 2x.
    const approach = (1 - Math.cos(2 * Math.PI * (time % 36) / 36 + .58)) * .5;
    const cx = .395 * w, cy = .51 * h;
    const dx = .015 * approach * w * (portrait ? .83 : 1);
    const dy = -.023 * approach * h * (portrait ? .54 : 1);
    function project(depth) {
      const zoom = 1 + (.043 + .207 * depth) * approach;
      g.translate(cx + dx * depth, cy + dy * depth);
      g.scale(zoom, zoom);
      g.translate(-cx, -cy);
    }

    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.save();
    project(0);
    g.drawImage(this.sky, 0, 0, width, height);
    g.restore();
    // Larger fragments are closer to the camera and move farther than Jupiter.
    for (const f of this.debris) {
      const travel = time*f.speed*(.5+f.size/14);
      const x = ((f.x+travel+.15)%1.3-.15)*w;
      const y = ((f.y+travel*.26+1.3)%1.3)*h;
      g.save();
      project(.15 + f.size * .04);
      drawShard(g, f, time, x,y,w,this.sprites);
      g.restore();
    }
    const scale = Math.min(w/930,h/760);
    const low = portrait ? height < 710 : height < 510;
    g.save();
    project(1);
    g.translate((.395 + .024*Math.sin(time*.038))*w, ((low ? .463 : .52)-.016*Math.sin(time*.062))*h);
    g.rotate(-.37 + .09*Math.sin(time*.053));
    g.scale(scale, scale);
    // The keel holds one spar. The other has peeled away from the frame.
    g.fillStyle = '#090a0e';
    g.beginPath();
    g.moveTo(-139, -14);
    g.lineTo(-86,-30);
    g.lineTo(35,-18);
    g.lineTo(-6,5);
    g.lineTo(-97,21);
    g.lineTo(-142,4);
    g.fill();
    for (let i = 0; i < 15; i++) {
      g.fillStyle = i % 4 ? '#6c5b4a' : '#232731';
      g.fillRect(-118+i*8,-3, 2, 19-i*.83);
    }
    for (let i = 0; i < 2; i++) {
      g.save();
      g.translate(-i*25, i*54 - 27);
      g.rotate(i*.203 + .05*Math.sin(time*.098+i));
      g.scale(1,.78+.12*Math.cos(time*.16+i));
      g.drawImage(this.spars[i], -160,-60,320,120);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = .86 + .1*Math.sin(time*1.4+i) + .04*Math.sin(time*3.6);
      codaGlow(g, i ? 54 : 96, 0, 81, '#ff692b9e', '#fe390836');
      g.restore();
    }
    // Fragments breaking up in the wake remain in the local ship frame.
    for (let i = 0; i < 62; i++) {
      const a = i*339.27;
      const u = (i*.61 + time*.004) % 1;
      const x = (i%2 ? 25 : 80)+u*148;
      const y = (i%2 ? 40 : -22)+Math.cos(a+time*.041)*(17+u*59);
      const hot = i%3 === 0;
      g.globalAlpha = (1-u)*.94;
      if (hot) codaGlow(g,x,y,9,'#fb491db0');
      g.fillStyle = hot ? '#ffba71' : i%2 ? '#161519' : '#96715b';
      g.fillRect(x,y,1.6 + 5*Math.sin(a+time*.26),1.1+i%3);
    }
    g.restore();
  }
}
