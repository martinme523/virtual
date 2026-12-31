import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

export type Side = -1|1;
export interface Anchor { x:number; y:number; scale:number }

function distance(a:NormalizedLandmark,b:NormalizedLandmark) {
  return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
}

export function openPalm(landmarks:ReadonlyArray<NormalizedLandmark>,handedness?:string) {
  if (landmarks.length!==21) return false;
  const wrist=landmarks[0];
  const span=distance(wrist,landmarks[9]);
  if(span<0.045) return false;
  const fingerLong=(base:number,joint:number,tip:number)=>{
    const first=landmarks[base];
    const bend=landmarks[joint];
    const end=landmarks[tip];
    return distance(end,wrist)>distance(bend,wrist)+span*.22 &&
      distance(end,first)>(distance(first,bend)+distance(bend,end))*.88;
  };
  const [index,little,thumb]=[landmarks[5],landmarks[17],landmarks[4]];
  const signedArea=(index.x-wrist.x)*(little.y-wrist.y)-(index.y-wrist.y)*(little.x-wrist.x);
  if(Math.abs(signedArea)<span*span*.24||distance(thumb,index)<span*.45) return false;
  // Check facing on the raw camera frame, before any selfie display mirroring.
  if((handedness==='Right'&&signedArea>0)||(handedness==='Left'&&signedArea<0)) return false;
  return fingerLong(5,6,8)&&fingerLong(9,10,12)&&fingerLong(13,14,16)&&fingerLong(17,18,20);
}

export function screenPalm(landmarks:ReadonlyArray<NormalizedLandmark>,sourceWidth:number,
  sourceHeight:number,width:number,height:number,mirror:boolean):Anchor {
  const cover=Math.max(width/sourceWidth,height/sourceHeight);
  const sourceW=sourceWidth*cover;
  const sourceH=sourceHeight*cover;
  const map=(point:NormalizedLandmark)=>({
    x:(mirror?1-point.x:point.x)*sourceW+(width-sourceW)/2,
    y:point.y*sourceH+(height-sourceH)/2,
  });
  const wrist=map(landmarks[0]);
  const middle=map(landmarks[9]);
  return {
    x:(wrist.x+middle.x)/2,
    y:wrist.y*.22+middle.y*.78,
    scale:Math.max(24,Math.min(Math.min(112,width*.24),Math.hypot(wrist.x-middle.x,wrist.y-middle.y)*.67)),
  };
}

export const angleDelta=(current:number,reference:number)=>((current-reference+540)%360)-180;

export function heading(alpha:number,beta:number,gamma:number) {
  const radians=Math.PI/180;
  const a=alpha*radians,b=beta*radians,g=gamma*radians;
  const horizontalX=-Math.cos(a)*Math.sin(g)-Math.sin(a)*Math.sin(b)*Math.cos(g);
  const horizontalY=-Math.sin(a)*Math.sin(g)+Math.cos(a)*Math.sin(b)*Math.cos(g);
  if(Math.hypot(horizontalX,horizontalY)<.28) return null;
  return ((Math.atan2(horizontalX,horizontalY)/radians)+360)%360;
}
