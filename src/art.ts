import * as T from 'three';

const palette = {
  gold: 0xffc785, yellow: 0xffe4a3, stone: 0xc89b91, shadow: 0x65517f,
  indigo: 0x241738, teal: 0x63e2cc, rose: 0xff869a, bronze: 0x87637a,
  road: 0x646083, water: 0x3f529e, skin: 0xe9a482,
};
const materialCache = new Map<string, T.MeshStandardMaterial>();
const unitBox = new T.BoxGeometry(1, 1, 1);
const ringGeometries = new Map<string, T.TorusGeometry>();

function mat(colour: number, glow = false) {
  const key = colour + ':' + glow;
  const cached = materialCache.get(key);
  if (cached) return cached;
  const result = new T.MeshStandardMaterial({
    color: colour, roughness: 0.78, emissive: glow ? colour : 0x000000,
    emissiveIntensity: glow ? 0.60 : 0,
  });
  materialCache.set(key, result);
  return result;
}

function block(parent: T.Object3D, x: number, y: number, z: number,
  w: number, h: number, d: number, colour: number, glow = false) {
  const mesh = new T.Mesh(unitBox, mat(colour, glow));
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  parent.add(mesh);
  return mesh;
}

function ring(parent: T.Object3D, x: number, y: number, z: number,
  radius: number, tube: number, colour: number, glow = false) {
  const key = radius + ':' + tube;
  let geometry = ringGeometries.get(key);
  if (!geometry) {
    geometry = new T.TorusGeometry(radius, tube, 6, 40);
    ringGeometries.set(key, geometry);
  }
  const mesh = new T.Mesh(geometry, mat(colour, glow));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function beam(parent: T.Object3D, a: T.Vector3, b: T.Vector3, w: number, colour: number, glow = false) {
  const delta = b.clone().sub(a);
  const mid = a.clone().lerp(b, 0.5);
  const mesh = block(parent, mid.x, mid.y, mid.z, w, delta.length(), w, colour, glow);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
  return mesh;
}
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);

function buildPerson(coat: number, hair: number, skin: number) {
  const group = new T.Group();
  const head = new T.Group();
  head.position.y = 0.98;
  group.add(head);
  block(head, 0, 0.18, 0, 0.48, 0.49, 0.47, skin);
  block(head, 0, 0.44, -0.05, 0.55, 0.16, 0.54, hair);
  block(head, 0, 0.25, -0.22, 0.55, 0.30, 0.11, hair);
  block(head, -0.19, 0.30, 0.22, 0.14, 0.16, 0.075, hair);
  for (const x of [-0.10, 0.10]) {
    block(head, x, 0.19, 0.244, 0.047, 0.047, 0.014, palette.indigo);
    block(head, x * 1.58, 0.10, 0.244, 0.053, 0.028, 0.015, 0xec8e8c);
  }
  block(head, 0.044, 0.072, 0.246, 0.105, 0.02, 0.02, 0x9f4f64);
  block(group, 0, 0.74, 0, 0.45, 0.48, 0.32, coat);
  block(group, 0, 0.92, 0.15, 0.35, 0.10, 0.11, palette.yellow);
  const arms = [-1, 1].map(side => {
    const joint = new T.Group();
    joint.position.set(0.28 * side, 0.91, 0);
    group.add(joint);
    block(joint, 0, -0.16, 0, 0.14, 0.34, 0.16, coat);
    block(joint, 0, -0.36, 0.014, 0.13, 0.11, 0.14, skin);
    return joint;
  });
  const legs = [-1, 1].map(side => {
    const joint = new T.Group();
    joint.position.set(0.115 * side, 0.52, 0);
    group.add(joint);
    block(joint, 0, -0.23, 0.01, 0.17, 0.42, 0.18, 0x565282);
    block(joint, 0, -0.46, 0.08, 0.19, 0.11, 0.30, 0xffe2ca);
    return joint;
  });
  return { group, head, arms, legs };
}

function bicycle() {
  const group = new T.Group();
  const wheels = [-0.73, 0.73].map(x => {
    const pivot = new T.Group();
    pivot.position.set(x, 0.33, 0);
    group.add(pivot);
    ring(pivot, 0, 0, 0, 0.32, 0.038, palette.indigo);
    ring(pivot, 0, 0, 0.007, 0.28, 0.013, palette.gold, true);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      beam(pivot, v(0,0,0), v(Math.cos(a)*0.28,Math.sin(a)*0.28,0), 0.012, palette.bronze);
    }
    return pivot;
  });
  const bars = [
    [v(-0.73,0.33,0),v(-0.27,0.85,0)], [v(-0.73,0.33,0),v(-0.04,0.36,0)],
    [v(-0.27,0.85,0),v(-0.04,0.36,0)], [v(-0.27,0.85,0),v(0.44,0.84,0)],
    [v(0.44,0.84,0),v(-0.04,0.36,0)], [v(0.44,0.84,0),v(0.73,0.33,0)],
    [v(0.44,0.84,0),v(0.53,1.04,0)], [v(0.53,1.04,-0.20),v(0.53,1.04,0.20)],
  ] as const;
  for (const [a,b] of bars) beam(group,a,b,0.052,palette.rose);
  block(group,-0.30,0.88,0,0.26,0.08,0.18,palette.indigo);
  block(group,0.48,0.91,0.04,0.15,0.11,0.19,palette.yellow,true);
  return { group, wheels };
}

function lantern(parent: T.Object3D, x: number, z: number) {
  block(parent,x,0.40,z,0.06,0.80,0.06,palette.bronze);
  block(parent,x,0.84,z,0.15,0.18,0.15,palette.yellow,true);
  block(parent,x,0.96,z,0.22,0.05,0.22,palette.bronze);
}

function buildCity() {
  const city = new T.Group();
  block(city,0,-0.32,0,12.7,0.58,6.25,0x382750);
  block(city,0,-0.065,-0.12,12.6,0.11,5.9,palette.water,true);
  block(city,0,-0.01,2.1,12.6,0.18,1.65,palette.road);
  block(city,0,-0.01,-2.48,12.6,0.18,1.18,palette.shadow);
  block(city,0,0.12,1.31,12.6,0.11,0.12,palette.stone);
  for (let i=0;i<21;i++) {
    const x=(i-10)*0.56;
    const z=-1.40 + ((i*5)%7)*0.37;
    block(city,x,-0.003,z,0.40+((i*3)%6)*0.21,0.008,0.024,i%3 ? 0x8478c6 : 0xf4a1bc,true);
  }
  for(let i=0;i<12;i++) {
    const x=(i-5.5)*1.02;
    block(city,x,0.24,1.31,0.055,0.34,0.055,palette.stone);
    if(i%2===0) lantern(city,x,1.55);
  }
  beam(city,v(-6.10,.42,1.31),v(6.10,.42,1.31),0.045,palette.bronze);

  // The Palace of Westminster and the illuminated clock tower.
  const westminster = new T.Group();
  westminster.position.set(-3.6,0,-2.32);
  city.add(westminster);
  block(westminster,-0.56,0.64,0,3.46,1.28,0.83,palette.stone);
  block(westminster,-0.56,1.32,0,3.62,0.15,0.94,palette.bronze);
  for (let i=0;i<13;i++) {
    const x=-2.18+i*0.27;
    block(westminster,x,1.47,0.47,0.11,0.27,0.12,palette.stone);
    for(const y of [0.36,0.79,1.13]) block(westminster,x,y,0.43,0.09,0.18,0.025,palette.yellow,true);
  }
  block(westminster,1.06,1.55,0,0.70,3.10,0.73,palette.stone);
  block(westminster,1.06,2.84,0,0.89,0.57,0.90,palette.bronze);
  block(westminster,1.06,3.18,0,0.92,0.13,0.92,palette.gold);
  const clock = new T.Mesh(new T.CircleGeometry(0.218,32),new T.MeshBasicMaterial({color:0xffecad}));
  clock.position.set(1.06,2.86,0.462);
  westminster.add(clock);
  ring(westminster,1.06,2.86,0.49,0.228,0.021,palette.indigo);
  beam(westminster,v(1.06,2.86,0.5),v(1.06,3.025,0.5),0.022,palette.indigo);
  beam(westminster,v(1.06,2.86,0.5),v(1.16,2.935,0.5),0.022,palette.indigo);
  for(let y=0.46;y<2.44;y+=0.43) {
    for (const x of [0.89,1.23]) block(westminster,x,y,0.371,0.067,0.26,0.02,palette.yellow,true);
  }
  const roof = new T.Mesh(new T.ConeGeometry(0.52,0.79,4),mat(palette.shadow));
  roof.rotation.y=Math.PI/4;
  roof.position.set(1.06,3.63,0);
  westminster.add(roof);
  block(westminster,1.06,4.07,0,0.07,0.26,0.07,palette.gold,true);

  // The London Eye, its capsules and the South Bank launch platforms.
  const wheel = new T.Group();
  wheel.position.set(3.20,2.16,-2.14);
  city.add(wheel);
  ring(wheel,0,0,0,1.69,0.038,0xc995ff,true);
  const rim=ring(wheel,0,0,0.108,1.72,0.052,0xffa1bc,true);
  const pods: T.Mesh[] = [];
  for(let i=0;i<24;i++) {
    const a=i*Math.PI/12;
    const x=Math.cos(a)*1.7;
    const y=Math.sin(a)*1.7;
    beam(wheel,v(0,0,-0.04),v(x,y,-0.04),0.019,0xe3c6ff,true);
    pods.push(block(wheel,x,y,0.11,0.19,0.12,0.24, i%3===0?0xfbe1a6:0xffbdde,true));
  }
  const supports = new T.Group();
  supports.position.copy(wheel.position);
  city.add(supports);
  beam(supports,v(0,0,0.20),v(-0.87,-2.12,0.63),0.11,0xe1bdec,true);
  beam(supports,v(0,0,0.20),v(0.87,-2.12,0.63),0.11,0xe1bdec,true);
  ring(supports,0,0,0.21,0.13,0.05,palette.yellow,true);
  for(const x of [-5.45,0.15,5.46]) {
    const h = x===0.15 ? 0.64 : 1.23;
    block(city,x,h/2,-2.39,0.86,h,0.78,0x5e4e7e);
    for(let i=0;i<3;i++) block(city,x+(i-1)*0.23,h*0.62,-1.98,0.065,0.12,0.035,palette.yellow,true);
  }
  for(const x of [1.15,2.5,3.8,5.1]) block(city,x,0.05,-0.70,0.61,0.13,0.25,palette.indigo);

  const bridge = new T.Group();
  city.add(bridge);
  block(bridge,-0.58,0.13,-0.40,0.67,0.17,3.46,palette.stone);
  for (const x of [-0.91,-0.25]) {
    for(let z=-1.92;z<1.18;z+=0.35) block(bridge,x,0.32,z,0.06,0.29,0.075,palette.yellow,true);
    beam(bridge,v(x,0.45,-2.08),v(x,0.45,1.28),0.045,palette.gold,true);
  }

  const bench = new T.Group();
  bench.position.set(0.18,0.08,2.34);
  city.add(bench);
  for(const z of [-0.18,0,0.18]) block(bench,0,0.36,z,2.0,0.09,0.13,palette.bronze);
  for(const y of [0.57,0.73]) block(bench,0,y,0.29,2.0,0.11,0.08,palette.bronze);
  for(const x of [-0.82,0.82]) {
    block(bench,x,0.18,0.05,0.10,0.37,0.41,palette.indigo);
    block(bench,x,0.42,0.29,0.08,0.72,0.08,palette.indigo);
  }
  return { city, wheel, rim, pods };
}

export type ArtPhase = 'cover'|'palm'|'appear'|'ride'|'turn'|'arrive'|'count'|'show'|'end';

export interface ArtFrame {
  phase: ArtPhase;
  elapsed: number;
  time: number;
  direction: -1|1;
  palm: { x: number; y: number; scale: number };
  turn: number;
  calm: boolean;
}

const clamp = (n: number, low=0, high=1) => Math.max(low,Math.min(high,n));
const ease = (n:number) => { const x=clamp(n); return x*x*(3-2*x); };

export class Art {
  private readonly scene = new T.Scene();
  private readonly camera = new T.OrthographicCamera(-1,1,1,-1,0.1,150);
  private readonly renderer:T.WebGLRenderer|null;
  private readonly software:CanvasRenderingContext2D|null;
  private ratio=1;
  private readonly london = buildCity();
  private readonly people = [buildPerson(palette.teal,0x302341,0xb97560), buildPerson(palette.rose,0x593250,palette.skin)];
  private readonly bike = bicycle();
  private readonly palmStage = new T.Group();
  private readonly cityStage = new T.Group();
  private width=1;
  private height=1;

  constructor(canvas: HTMLCanvasElement) {
    const webgl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
    this.renderer=webgl ? new T.WebGLRenderer({canvas,context:webgl,alpha:true,antialias:true}) : null;
    this.renderer?.setClearColor(0x000000,0);
    if(this.renderer) this.renderer.outputColorSpace=T.SRGBColorSpace;
    this.software=this.renderer ? null : canvas.getContext('2d');
    if(!this.renderer&&!this.software) throw new Error('No graphics context is available.');
    this.camera.position.set(0,0,35);
    this.scene.add(new T.HemisphereLight(0xffeedf,0x987abd,2.05));
    const light=new T.DirectionalLight(0xffe1cc,2.20);
    light.position.set(-4,7,6);
    this.scene.add(light,this.cityStage,this.palmStage);
    this.cityStage.add(this.london.city);
    if(this.bike.group.parent!==this.palmStage) this.palmStage.add(this.bike.group);
  }

  resize(width:number,height:number) {
    this.width=width;
    this.height=height;
    this.camera.left=-width/100;
    this.camera.right=width/100;
    this.camera.top=height/100;
    this.camera.bottom=-height/100;
    this.camera.updateProjectionMatrix();
    this.ratio=Math.min(devicePixelRatio||1,1.65);
    if(this.renderer) {
      this.renderer.setPixelRatio(this.ratio);
      this.renderer.setSize(width,height,false);
    } else if(this.software) {
      this.software.canvas.width=Math.round(width*this.ratio);
      this.software.canvas.height=Math.round(height*this.ratio);
      this.software.setTransform(this.ratio,0,0,this.ratio,0,0);
    }
  }

  render(frame:ArtFrame) {
    const {phase,time,elapsed,direction,palm,turn,calm}=frame;
    const cityVisible=['arrive','count','show','end'].includes(phase);
    const palmVisible=['appear','ride','turn'].includes(phase);
    this.cityStage.visible=cityVisible;
    this.palmStage.visible=palmVisible;
    for(const {group,head,arms,legs} of this.people) {
      group.visible=phase!=='cover';
      group.rotation.set(0,0,0);
      head.rotation.set(0,0,0);
      for(const arm of arms) arm.rotation.set(0,0,0);
      for(const leg of legs) leg.rotation.set(0,0,0);
      const parent=cityVisible ? this.london.city : this.palmStage;
      if(group.parent!==parent) parent.add(group);
    }
    if(cityVisible) {
      const px=Math.min(this.width*.96,this.height*.67);
      const reveal=phase==='arrive' && !calm ? 0.68+0.32*ease(elapsed/1.15) : 1;
      this.cityStage.scale.setScalar(px/(50*13.0)*reveal);
      this.cityStage.rotation.set(0.21,0.08+clamp(turn,-28,28)*0.006,0);
      this.cityStage.position.set(0,-this.height*.22/50,0);
      this.london.wheel.rotation.z=calm ? 0.09 : time*0.085;
      const leds=[0xffa1bc,0x82baff,0xffce86,0xde9bff,0x86efda];
      const cue=phase==='show'?Math.floor(elapsed/4):0;
      this.london.rim.material=mat(leds[cue%leds.length],true);
      this.london.pods.forEach((pod,i)=>{
        pod.rotation.z=-this.london.wheel.rotation.z;
        if(phase==='show') {
          const band=calm?i:Math.floor(i/3+elapsed*4);
          pod.material=mat(band%4===0?palette.yellow:leds[cue%leds.length],true);
        } else pod.material=mat(i%3===0?0xfbe1a6:0xffbdde,true);
      });
      const approach=ease((elapsed-0.18)/5.16);
      const parked=direction*(-2.70);
      const cycling=phase==='arrive'&&elapsed<2.3;
      const bikeX=cycling ? direction*(-5.8)+direction*3.1*ease(elapsed/2.3) : parked;
      if(this.bike.group.parent!==this.london.city) this.london.city.add(this.bike.group);
      this.bike.group.visible=true;
      this.bike.group.position.set(bikeX,0.095,2.35);
      this.bike.group.scale.set(direction*0.92,0.92,0.92);
      if(cycling) for(const wheel of this.bike.wheels) wheel.rotation.z=-elapsed*9*direction;
      const kiss=phase==='show' && elapsed>18 && elapsed<23;
      const embrace=phase==='show' && elapsed>12 || phase==='end';
      for(let i=0;i<this.people.length;i++) {
        const p=this.people[i];
        const side=i===0 ? -1 : 1;
        p.group.scale.setScalar(1.14);
        const seatX=0.18+side*(embrace ? 0.26 : 0.43);
        const riding=phase==='arrive' && elapsed<5.4;
        const walking=riding && !calm ? Math.sin(elapsed*9+i)*0.48 : 0;
        const seatProgress=phase==='arrive'?ease((elapsed-5.1)/0.82):1;
        const walkingProgress=ease((elapsed-2.30)/3.1);
        const pathX=cycling ? bikeX+(i-.5)*.54
          : phase==='arrive' ? (1-walkingProgress)*parked+walkingProgress*seatX : seatX;
        p.group.position.set(pathX,cycling?0.76:0.09+0.05*Math.abs(walking)+0.23*seatProgress,
          2.30-side*0.13*(1-approach));
        if(cycling) p.group.scale.setScalar(0.80);
        p.group.rotation.y=(1-seatProgress)*(direction*Math.PI/2) + seatProgress*(embrace?-side*0.30:Math.PI*0.88);
        p.legs.forEach((leg,j)=> { leg.rotation.x=seatProgress*(-1.42)+(j===0?walking:-walking); });
        p.arms.forEach((arm,j)=> { arm.rotation.x=j===1-i && embrace ? -1.30 : 0.32*seatProgress; });
        if(embrace) p.arms[1-i].rotation.z=-side*0.88;
        if(kiss) {
          const lean=ease((elapsed-18)/0.7)*ease((23-elapsed)/0.8);
          p.group.rotation.y=-side*(0.3+1.16*lean);
          p.group.position.x-=side*0.050*lean;
          p.head.rotation.z=side*0.18*lean;
          p.head.position.x=side*(-0.15)*lean;
        } else {
          p.head.position.x=0;
        }
      }
    }
    if(palmVisible) {
      const ride=phase==='ride'?ease((elapsed-.34)/2.36):phase==='turn'?1:0;
      const mounting=phase==='ride'?ease(elapsed/.42):0;
      const edge=direction===1?this.width+150:-150;
      const x=palm.x+(edge-palm.x)*ride;
      const pop=clamp(elapsed/.72,0,1);
      const settle=phase==='appear'&&!calm?(1-pop)**2*Math.sin(pop*Math.PI*3)*14:0;
      this.palmStage.position.set((x-this.width/2)/50,(this.height/2-palm.y+ride*18+settle)/50,0);
      const spring=calm?ease(pop):1-(1-pop)**2*Math.cos(pop*Math.PI*2.1);
      const scale=palm.scale/50*(phase==='appear'?0.09+0.91*spring:1);
      this.palmStage.scale.setScalar(scale);
      this.palmStage.rotation.set(0.1,0,0);
      if(this.bike.group.parent!==this.palmStage) this.palmStage.add(this.bike.group);
      this.bike.group.position.set(0,0,0);
      this.bike.group.visible=phase==='ride'||phase==='turn';
      const bikeGrowth=phase==='ride'?Math.max(.01,mounting):1;
      this.bike.group.scale.set(direction*bikeGrowth,bikeGrowth,bikeGrowth);
      this.bike.wheels.forEach(wheel=>{wheel.rotation.z=-elapsed*8*direction;});
      for(let i=0;i<this.people.length;i++) {
        const p=this.people[i];
        const bounce=calm?0:Math.sin(time*4+i)*0.04;
        p.group.scale.setScalar(1-mounting*.24);
        p.group.position.set((i-0.5)*(.64-.11*mounting),.64*mounting+bounce,0.12);
        p.group.rotation.y=(1-mounting)*(i-.5)*.28+mounting*direction*.9;
        if(phase==='appear') p.arms[i].rotation.z=(i===0?-1:1)*(0.9+Math.sin(time*8)*0.42);
        if(phase==='ride') {
          p.legs.forEach((leg,j)=>{leg.rotation.x=mounting*(-.5+(calm?0:Math.sin(elapsed*9+j*Math.PI+i)*.5));});
        }
      }
    }
    if(this.renderer) this.renderer.render(this.scene,this.camera);
    else this.drawSoftware();
  }

  private drawSoftware() {
    const ctx=this.software;
    if(!ctx) return;
    this.scene.updateMatrixWorld(true);
    type Point={x:number;y:number;z:number};
    const faces:Array<{points:Point[];depth:number;colour:string}>=[];
    const point=new T.Vector3();
    this.scene.traverseVisible(object=>{
      if(!(object instanceof T.Mesh) || Array.isArray(object.material)) return;
      const geometry=object.geometry as T.BufferGeometry;
      const material=object.material as T.MeshStandardMaterial|T.MeshBasicMaterial;
      if(!material.color) return;
      const vertices=geometry.getAttribute('position');
      const indices=geometry.getIndex();
      if(!indices) return;
      const positions:Array<Point>=[];
      for(let i=0;i<vertices.count;i++) {
        point.fromBufferAttribute(vertices,i).applyMatrix4(object.matrixWorld);
        positions.push({x:this.width/2+point.x*50,y:this.height/2-point.y*50,z:point.z});
      }
      const rgb=material.color.getHex();
      const drawFace=(offset:number,quad:boolean)=>{
        const a=positions[indices.getX(offset)];
        const b=positions[indices.getX(offset+1)];
        const c=positions[indices.getX(offset+2)];
        const area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
        if(area>=-0.02) return;
        const polygon=quad ? [a,b,positions[indices.getX(offset+4)],c] : [a,b,c];
        const depth=polygon.reduce((sum,p)=>sum+p.z,0)/polygon.length;
        const dy1=b.y-a.y,dy2=c.y-a.y,dz1=b.z-a.z,dz2=c.z-a.z;
        const dx1=b.x-a.x,dx2=c.x-a.x;
        const nx=(dy1*dz2-dz1*dy2)/50;
        const ny=(dx1*dz2-dz1*dx2)/50;
        const nz=-area/2500;
        const light=(nx*-.30+ny*.68+nz*.53)/(Math.hypot(nx,ny,nz)||1);
        const lit='emissiveIntensity' in material&&material.emissiveIntensity>0;
        const shade=lit ? Math.max(.86,.94+light*.15) : .68+(light+1)*.21;
        const channel=(shift:number)=>Math.min(255,Math.round(((rgb>>shift)&255)*shade+8));
        faces.push({points:polygon,depth,colour:'rgb('+channel(16)+','+channel(8)+','+channel(0)+')'});
      };
      for(let i=0;i<indices.count;i+=geometry===unitBox?6:3) drawFace(i,geometry===unitBox);
    });
    faces.sort((a,b)=>a.depth-b.depth);
    ctx.clearRect(0,0,this.width,this.height);
    ctx.lineWidth=.42;
    for(const face of faces) {
      ctx.beginPath();
      ctx.moveTo(face.points[0].x,face.points[0].y);
      for(const next of face.points.slice(1)) ctx.lineTo(next.x,next.y);
      ctx.closePath();
      ctx.fillStyle=face.colour;
      ctx.strokeStyle=face.colour;
      ctx.fill();
      ctx.stroke();
    }
  }
}
