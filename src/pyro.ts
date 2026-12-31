import type { ArtFrame } from './art';
import type { Anchor } from './tracking';

export const SHOW_SECONDS = 60;
const TAU=Math.PI*2;
const palette=['#ffd374','#ef93ff','#84befc','#ff867e','#8af6d6','#fff0b2'];
const random=(min:number,max:number)=>min+Math.random()*(max-min);

interface Spark { x:number; y:number; life:number; size:number; colour:string }
interface Rocket {
  start:number; duration:number; fromX:number; fromY:number; x:number; y:number;
  colour:string; sparks:Spark[]; heard:boolean;
}
interface Glitter {
  x:number; y:number; vx:number; vy:number; start:number; life:number; size:number; colour:string;
}
interface LetterPoint { x:number; y:number; phase:number; colour:string }

export class Effects {
  private readonly canvas:HTMLCanvasElement;
  private readonly ctx:CanvasRenderingContext2D;
  private width=1;
  private height=1;
  private rockets:Rocket[]=[];
  private nextLaunch=0;
  private wave=0;
  private glitter:Glitter[]=[];
  private readonly name:string;
  private letters:LetterPoint[]=[];
  private readonly stars=Array.from({length:150},()=>({x:Math.random(),y:Math.random(),a:random(.13,.66)}));
  private readonly palmBits=Array.from({length:38},()=>({a:random(0,TAU),r:random(0.16,1),v:random(0.3,1.1),p:Math.random()}));

  constructor(canvas:HTMLCanvasElement,name:string,private readonly burstSound:(pan:number)=>void) {
    this.canvas=canvas;
    const ctx=canvas.getContext('2d');
    if(!ctx) throw new Error('This browser cannot draw the fireworks.');
    this.ctx=ctx;
    this.name=name;
  }

  sparkle(anchor:Anchor,at:number,calm:boolean) {
    const speed=32+anchor.scale*.65;
    for(let index=0;index<(calm?4:16);index++) {
      const direction=random(0,TAU);
      const velocity=random(.2,1.4)*speed;
      this.glitter.push({
        x:anchor.x+random(-3,3),y:anchor.y+random(-3,3),
        vx:Math.cos(direction)*velocity,vy:Math.sin(direction)*velocity*.63-speed*.4,
        start:at,life:random(.43,1.16),size:random(1.1,2.7),colour:palette[index%3===0?1:5],
      });
    }
  }

  clearGlitter() { this.glitter=[]; }

  private drawGlitter(time:number,calm:boolean) {
    const c=this.ctx;
    this.glitter=this.glitter.filter(spark=>time-spark.start<spark.life);
    c.globalCompositeOperation='lighter';
    for(const spark of this.glitter) {
      const age=time-spark.start;
      const life=1-age/spark.life;
      const x=spark.x+(calm?0:spark.vx*age);
      const y=spark.y+(calm?0:spark.vy*age+35*age*age);
      c.globalAlpha=life;
      this.diamond(x,y,spark.size*(.45+life*.55),spark.colour);
      if(age<.19) this.glow(x,y,11,spark.colour+'42');
    }
    c.globalAlpha=1;
    c.globalCompositeOperation='source-over';
  }

  resize(width:number,height:number) {
    const ratio=Math.min(window.devicePixelRatio||1,1.7);
    this.width=width;
    this.height=height;
    this.canvas.width=Math.round(width*ratio);
    this.canvas.height=Math.round(height*ratio);
    this.ctx.setTransform(ratio,0,0,ratio,0,0);
    this.letters=this.letterPixels();
  }

  reset() {
    this.rockets=[];
    this.nextLaunch=0;
    this.wave=0;
  }

  private letterPixels():LetterPoint[] {
    const map=document.createElement('canvas');
    map.width=Math.max(280,Math.min(this.width,900));
    map.height=280;
    const ink=map.getContext('2d',{willReadFrequently:true});
    if(!ink) return [];
    ink.fillStyle='white';
    ink.textAlign='center';
    ink.textBaseline='middle';
    const write=(line:string,y:number,max:number)=>{
      let size=max;
      ink.font='bold '+size+'px system-ui';
      const allowed=map.width*.91;
      if(ink.measureText(line).width>allowed) {
        size=Math.floor(size*allowed/ink.measureText(line).width);
        ink.font='bold '+size+'px system-ui';
      }
      ink.fillText(line,map.width/2,y);
    };
    const size=Math.min(90,map.width*.165);
    write('HAPPY',59,size);
    write('NEW YEAR',59+size*.85,size);
    write(this.name||'2027',66+size*1.63,Math.min(64,size*.70));
    const raster=ink.getImageData(0,0,map.width,map.height).data;
    const points:LetterPoint[]=[];
    const grid=map.width<450?4:5;
    for(let y=4;y<map.height;y+=grid) for(let x=3;x<map.width;x+=grid) {
      if(raster[(y*map.width+x)*4+3]<126) continue;
      points.push({x:(x-map.width/2)*Math.min(1,(this.width*.96)/map.width),
        y:y-44,phase:random(0,TAU),colour:palette[(y>59+size*1.2 ? 1 : x%4===0 ? 5 : 0)]});
    }
    return points;
  }

  private diamond(x:number,y:number,r:number,colour:string) {
    const c=this.ctx;
    c.fillStyle=colour;
    c.beginPath();
    c.moveTo(x-r*2,y);c.lineTo(x-r*.38,y-r*.38);c.lineTo(x,y-r*2);
    c.lineTo(x+r*.38,y-r*.38);c.lineTo(x+r*2,y);c.lineTo(x+r*.38,y+r*.38);
    c.lineTo(x,y+r*2);c.lineTo(x-r*.38,y+r*.38);c.closePath();c.fill();
  }

  private glow(x:number,y:number,r:number,colour:string) {
    const c=this.ctx;
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,colour);g.addColorStop(1,'#00000000');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
  }

  private launch(time:number,fromX:number,fromY:number,x:number,y:number,colour:string,shape:number,calm:boolean) {
    const count=calm?28:shape===1?64:86;
    const sparks=Array.from({length:count},(_,i)=>{
      const a=i/count*TAU+random(-0.055,0.055);
      const r=shape===1?random(.71,.85):shape===2?random(.31,1.04):random(.57,1.18);
      return {x:Math.cos(a)*r,y:Math.sin(a)*r,life:random(1.75,3.35),
        size:random(.9,2.3),colour:i%7===0?'#fff5c4':colour};
    });
    this.rockets.push({start:time,duration:random(.39,.82),fromX,fromY,x,y,colour,sparks,heard:false});
  }

  private schedule(time:number,calm:boolean) {
    if(time<this.nextLaunch||time>=59.45) return;
    const closing=time>47;
    const fan=this.wave%5===1||closing;
    const count=calm?1:fan?5:this.wave%3===0?3:2;
    const colour=palette[Math.floor(this.wave/2)%palette.length];
    const wheelX=this.width*.74;
    const wheelY=this.height*.65;
    for(let i=0;i<count;i++) {
      const across=count===1?.54:i/(count-1);
      const angle=(across-.5)*Math.PI*.86;
      const ground=this.wave%5===2;
      const sourceX=ground ? this.width*(.31+across*.59)
        : wheelX+Math.sin(angle)*Math.min(this.width*.083,46);
      const sourceY=ground?this.height*.74:wheelY-Math.cos(angle)*Math.min(this.width*.085,48);
      const x=fan ? this.width*(.12+across*.76)+random(-9,9)
        : this.width*random(.13,.89);
      const y=(fan?.23+Math.abs(across-.5)*.39:random(.18,.42))*this.height;
      const dye=closing?palette[(i+this.wave)%palette.length]:colour;
      this.launch(time+i*(closing?.07:.12),sourceX,sourceY,x,y,dye,this.wave%3,calm);
    }
    this.wave++;
    this.nextLaunch=time+(calm?2.4:closing?.64:fan?1.28:.95);
  }

  private fireworks(time:number,calm:boolean) {
    const c=this.ctx;
    this.schedule(time,calm);
    this.rockets=this.rockets.filter(b=>time-b.start < 4.25);
    const extent=Math.min(this.width*.25,this.height*.29,195);
    c.globalCompositeOperation='lighter';
    for(const burst of this.rockets) {
      const age=time-burst.start;
      if(age<0) continue;
      if(age<burst.duration) {
        const r=age/burst.duration;
        const x=burst.fromX+(burst.x-burst.fromX)*r;
        const y=burst.fromY+(burst.y-burst.fromY)*Math.pow(r,.73);
        const grad=c.createLinearGradient(x,y,x-(burst.x-burst.fromX)*.11,y+36);
        grad.addColorStop(0,'#fff3d4');grad.addColorStop(.4,burst.colour+'d9');grad.addColorStop(1,'#ffffff00');
        c.strokeStyle=grad;c.lineWidth=2.5;c.beginPath();
        c.moveTo(x,y);c.lineTo(x-(burst.x-burst.fromX)*.11,y+36);c.stroke();
        this.glow(x,y,18,burst.colour+'80');
        continue;
      }
      const s=age-burst.duration;
      if(!burst.heard) {
        burst.heard=true;
        if(s<.20) this.burstSound(burst.x/this.width*2-1);
      }
      if(s<.48) this.glow(burst.x,burst.y,extent*.82,burst.colour+(s<.20?'4a':'1c'));
      for(const spark of burst.sparks) {
        if(s>spark.life) continue;
        const drag=(t:number)=>1-Math.exp(-t*1.6);
        const t=Math.max(0,s-(calm?.06:.13));
        const x=burst.x+spark.x*drag(s)*extent;
        const y=burst.y+(spark.y*drag(s)+s*s*.086)*extent;
        c.globalAlpha=Math.pow(1-s/spark.life,.78)*(.81+.19*Math.sin(s*18+spark.x*8));
        c.strokeStyle=spark.colour;c.lineWidth=spark.size;c.beginPath();
        c.moveTo(burst.x+spark.x*drag(t)*extent,burst.y+(spark.y*drag(t)+t*t*.086)*extent);
        c.lineTo(x,y);c.stroke();
        c.fillStyle=spark.colour;c.fillRect(x-.7,y-.7,1.4,1.4);
      }
      c.globalAlpha=1;
    }
    c.globalCompositeOperation='source-over';
  }

  private coverHand(time:number,calm:boolean) {
    const c=this.ctx;
    const small=this.width<700;
    const x=this.width*(small?.50:.72);
    const y=this.height*(small?.31:.48);
    const size=Math.min(this.width*(small?.67:.33),this.height*(small?.36:.58));
    this.glow(x,y,size*.79,'#dc7a8b52');
    this.glow(x,y,size*.49,'#ec9a7770');
    c.save();
    c.translate(x,y);
    c.scale(size/240,size/240);
    c.strokeStyle='#ffc7a48e';c.lineWidth=1.2;c.lineCap='round';
    for(const sx of [-1,1]) for(const sy of [-1,1]) {
      c.beginPath();
      c.moveTo(sx*64,sy*100);c.lineTo(sx*94,sy*100);
      c.quadraticCurveTo(sx*104,sy*100,sx*104,sy*90);
      c.lineTo(sx*104,sy*65);c.stroke();
    }
    const hand=new Path2D('M -32 91 C -39 73 -44 57 -56 42 L -80 11 C -91 -4 -81 -15 -68 -9 L -44 9 L -44 -47 C -44 -64 -28 -67 -24 -51 L -19 -21 L -17 -78 C -16 -94 0 -94 2 -79 L 5 -27 L 12 -70 C 15 -86 31 -82 32 -66 L 32 -21 L 41 -53 C 46 -68 60 -61 60 -46 L 57 13 C 55 48 37 62 34 91');
    const fill=c.createLinearGradient(0,-86,0,96);
    fill.addColorStop(0,'#ffd5a435');fill.addColorStop(1,'#e483b611');
    c.fillStyle=fill;c.fill(hand);
    c.strokeStyle='#ffe5bd';c.lineWidth=2.4;c.shadowBlur=14;c.shadowColor='#ffc38c';
    c.stroke(hand);
    c.shadowBlur=0;
    for(let i=0;i<13;i++) {
      const a=i*TAU/13+(calm?0:time*.13);
      const spread=64+i%4*12;
      c.globalAlpha=.42+(i%5)*.12;
      this.diamond(Math.cos(a)*spread,Math.sin(a)*spread*.89,1.2+i%3*.42,palette[i%2?0:1]);
    }
    this.diamond(3,9,7,'#fff1b8');
    c.restore();
    c.globalAlpha=1;
  }

  render(frame:ArtFrame) {
    const c=this.ctx;
    c.clearRect(0,0,this.width,this.height);
    const {phase,elapsed,time,palm,calm}=frame;
    if(phase==='cover'||phase==='arrive'||phase==='count'||phase==='show'||phase==='end') {
      for(const star of this.stars) {
        c.globalAlpha=star.a*(calm?0.70:0.77+0.23*Math.sin(time*.78+star.x*20));
        c.fillStyle=star.a>.55?'#ffd6a8':'#cac5ff';
        c.fillRect(star.x*this.width,star.y*this.height*.81,star.a*2.4,star.a*2.4);
      }
      c.globalAlpha=1;
    }
    if(phase==='cover') this.coverHand(time,calm);
    if(phase==='appear'||phase==='ride') {
      const strength=phase==='ride'?Math.max(0,1-elapsed/2):1;
      const radius=palm.scale*.68;
      this.glow(palm.x,palm.y,radius*1.6,'#ffb86f4b');
      c.globalCompositeOperation='lighter';
      for(const bit of this.palmBits) {
        const f=calm?bit.p:(bit.p+time*bit.v*.34)%1;
        const x=palm.x+Math.cos(bit.a+f)*radius*bit.r*(.3+f);
        const y=palm.y+Math.sin(bit.a)*radius*.54-f*radius*1.7;
        c.globalAlpha=Math.sin(f*Math.PI)*strength;
        this.diamond(x,y,1.1+bit.r*1.5,bit.r>.73?'#ffd3a5':'#ffbded');
      }
      c.globalCompositeOperation='source-over';
      c.globalAlpha=1;
    }
    if(phase==='show') this.fireworks(elapsed,calm);
    if(phase==='show'&&elapsed>=46||phase==='end') {
      const t=phase==='end'?14+elapsed:elapsed-46;
      const arrive=Math.min(1,t/2.55);
      const fade=phase==='end'?Math.max(.65,1-elapsed*.12):1;
      const letterY=Math.max(80,this.height*.15);
      if(arrive>0.22) this.glow(this.width*.5,letterY+62,Math.min(this.width*.59,300),'#1b1020ad');
      c.globalCompositeOperation='lighter';
      for(const dot of this.letters) {
        const shimmer=calm ? .9 : .73+.26*Math.cos(time*5+dot.phase);
        const fly=(1-arrive)*(1-arrive);
        const x=this.width*.5+dot.x*(1-fly)+Math.sin(dot.phase)*fly*65;
        const y=letterY+dot.y*(1-fly)+fly*this.height*.43;
        c.globalAlpha=arrive*shimmer*fade;
        this.diamond(x,y,(calm?1.16:1.05+shimmer*.63),dot.colour);
      }
      c.globalAlpha=1;c.globalCompositeOperation='source-over';
    }
    if(phase==='show'&&elapsed>18.4&&elapsed<22.9&&!calm) {
      const progress=(elapsed-18.4)/4.5;
      c.globalAlpha=Math.sin(progress*Math.PI)*.85;
      for(let i=0;i<4;i++) this.diamond(this.width*.51+Math.sin(progress*3+i)*26,
        this.height*(.72-progress*.10)-i*8,2.6,'#ffb9d5');
      c.globalAlpha=1;
    }
    if(phase!=='cover') this.drawGlitter(time,calm);
  }
}
