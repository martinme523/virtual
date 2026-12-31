import './style.css';
import type { HandLandmarker } from '@mediapipe/tasks-vision';
import { Art, type ArtPhase } from './art';
import { Effects, SHOW_SECONDS } from './pyro';
import { angleDelta, fingerRub, heading, openPalm, rightWindow, RubGesture, screenPalm, type Anchor } from './tracking';
import { ShowAudio } from './audio';

function element<T extends HTMLElement>(id:string):T {
  const found=document.getElementById(id);
  if(!found) throw new Error('Missing interface element: '+id);
  return found as T;
}

const app=element('app');
const video=element<HTMLVideoElement>('camera');
const hint=element('hint');
const reticle=element('reticle');
const countdown=element('countdown');
const startButton=element<HTMLButtonElement>('open-camera');
const followButton=element<HTMLButtonElement>('follow');
const soundButton=element<HTMLButtonElement>('sound');
const sound=new ShowAudio();
const rub=new RubGesture();
soundButton.addEventListener('click',()=>{
  sound.unlock();
  sound.setMuted(!sound.muted);
  soundButton.textContent=sound.muted?'Sound off':'Sound on';
  soundButton.setAttribute('aria-pressed',String(!sound.muted));
});
const errorBox=element('error');
const creatorMode=new URLSearchParams(location.search).has('create');
const personalised=new URLSearchParams(location.hash.slice(1));
const nameOf=(text:string)=>Array.from(text.trim().replace(/[\r\n\t]/g,' ')).slice(0,28).join('');
const recipient=nameOf(personalised.get('to')??'');
const calm=matchMedia('(prefers-reduced-motion: reduce)');
const londonPhases=new Set<ArtPhase>(['arrive','count','show','end']);
const cameraSettings:MediaStreamConstraints={
  audio:false,
  video:{facingMode:{ideal:'environment'},width:{ideal:960},height:{ideal:720},frameRate:{ideal:30,max:30}},
};

element('cover').hidden=creatorMode;
element('creator').hidden=!creatorMode;
element('create-link').hidden=creatorMode||Boolean(recipient);
if(recipient) element('invited').textContent='FOR '+recipient;
const inviteForm=element<HTMLFormElement>('invite-form');
const input=element<HTMLInputElement>('recipient');
const shareUrl=element<HTMLInputElement>('share-url');
inviteForm.addEventListener('input',()=>{
  input.setCustomValidity('');
  element('created').hidden=true;
  element('copy-status').textContent='';
});
inviteForm.addEventListener('submit',event=>{
  event.preventDefault();
  const name=nameOf(input.value);
  if(!name) {
    input.setCustomValidity('Enter a recipient’s name.');
    input.reportValidity();
    return;
  }
  const url=new URL(location.href);
  url.searchParams.delete('create');
  url.hash=new URLSearchParams({to:name}).toString();
  shareUrl.value=url.href;
  element<HTMLAnchorElement>('preview').href=url.href;
  element('created').hidden=false;
  element('copy').focus();
});
element('copy').addEventListener('click',async()=>{
  try {
    await navigator.clipboard.writeText(shareUrl.value);
    element('copy-status').textContent='Link copied.';
  } catch {
    shareUrl.focus();
    shareUrl.select();
    element('copy-status').textContent='Use your browser’s Copy command to copy the link.';
  }
});

let art:Art|null=null;
let effects:Effects|null=null;
try {
  art=new Art(element<HTMLCanvasElement>('scene'));
  effects=new Effects(element<HTMLCanvasElement>('effects'),recipient,pan=>sound.fire(pan));
} catch {
  if(!creatorMode) {
    errorBox.textContent='This browser could not start 3D graphics. Open this link in Safari or Chrome on your phone.';
    errorBox.hidden=false;
    startButton.disabled=true;
  }
}

let phase:ArtPhase='cover';
let runningTime=0;
let phaseTime=0;
let screenWidth=1;
let screenHeight=1;
let lastFrame=performance.now();
let cameraStream:MediaStream|null=null;
let wakeLock:WakeLockSentinel|null=null;

async function keepScreenOn() {
  if(!cameraStream||document.hidden||wakeLock&&!wakeLock.released||!navigator.wakeLock) return;
  const session=setupId;
  try {
    const lock=await navigator.wakeLock.request('screen');
    if(session!==setupId) await lock.release();
    else wakeLock=lock;
  } catch {
    // A denied wake lock leaves the device’s normal display timeout in effect.
  }
}
let tracker:HandLandmarker|null=null;
let loadTracker:Promise<HandLandmarker>|null=null;
let nextDetection=0;
let lastVideoTime=-1;
let sinceOpen:number|null=null;
let lastHandSeen=-Infinity;
let openFrames=0;
let anchor:Anchor={x:0,y:0,scale:36};
let anchorReady=false;
let londonOnScreen=false;
let sensorHeading:number|null=null;
let baseHeading:number|null=null;
let motionDenied=false;
let setupId=0;
let previousCountdown=0;
let announced=false;

function resize() {
  const dimensions=app.getBoundingClientRect();
  screenWidth=Math.max(dimensions.width,1);
  screenHeight=Math.max(dimensions.height,1);
  art?.resize(screenWidth,screenHeight);
  effects?.resize(screenWidth,screenHeight);
}
new ResizeObserver(resize).observe(app);
resize();

function setPhase(next:ArtPhase) {
  phase=next;
  phaseTime=0;
  app.dataset.stage=next;
  if(!londonPhases.has(next)) app.dataset.london='false';
  soundButton.hidden=next==='cover';
  element('cover').hidden=next!=='cover'||creatorMode;
  element('ar-hud').hidden=next==='cover';
  element('end').hidden=next==='cover';
  element('create-link').hidden=next!=='cover'||creatorMode||Boolean(recipient);
  reticle.hidden=next!=='palm';
  countdown.hidden=next!=='count';
  followButton.hidden=true;
  element('after-show').hidden=next!=='end';
  const captions:Record<ArtPhase,string>={
    cover:'',
    palm:'Show your open palm to meet them. Rub thumb and index finger to make glitter.',
    appear:'Rub thumb and index finger to make glitter.',
    ride:'',
    turn:'Turn your phone to the right to find London.',
    arrive:'',
    count:'',
    show:'',
    end:'',
  };
  hint.textContent=captions[next];
  if(next==='palm') {
    sinceOpen=null;
    anchorReady=false;
    lastHandSeen=-Infinity;
    openFrames=0;
    lastVideoTime=-1;
  }
  if(next==='ride') baseHeading=sensorHeading;
  if(next==='cover') {
    londonOnScreen=false;
    baseHeading=null;
    rub.reset();
    effects?.clearGlitter();
    sound.stop();
  }
  if(next==='count') {
    previousCountdown=3;
    countdown.textContent='3';
    sound.cue(false);
  }
  if(next==='show') {
    effects?.reset();
    sound.startShow();
    announced=false;
    element('accessible-greeting').textContent='';
  }
}

function updateHeading(event:DeviceOrientationEvent) {
  if(event.alpha===null||event.beta===null||event.gamma===null) return;
  const next=heading(event.alpha,event.beta,event.gamma);
  if(next===null) return;
  sensorHeading=next;
  if((phase==='ride'||phase==='turn')&&baseHeading===null) baseHeading=next;
}
window.addEventListener('deviceorientation',updateHeading,{passive:true});

type MotionConstructor=typeof DeviceOrientationEvent&{requestPermission?:()=>Promise<PermissionState>};

function askForMotion() {
  motionDenied=false;
  const sensor=window.DeviceOrientationEvent as MotionConstructor|undefined;
  if(!sensor) {
    motionDenied=true;
    return;
  }
  if(typeof sensor.requestPermission==='function') {
    void sensor.requestPermission().then(result=>{motionDenied=result!=='granted';})
      .catch(()=>{motionDenied=true;});
  }
}

function getTracker() {
  if(tracker) return Promise.resolve(tracker);
  if(!loadTracker) {
    const assets=new URL('./ar/',document.baseURI);
    loadTracker=import('@mediapipe/tasks-vision').then(async ({FilesetResolver,HandLandmarker})=>{
      const files=await FilesetResolver.forVisionTasks(new URL('wasm/',assets).href.replace(/\/$/,''));
      return HandLandmarker.createFromOptions(files,{
        baseOptions:{modelAssetPath:new URL('hand_landmarker.task',assets).href,delegate:'CPU'},
        runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.60,
        minHandPresenceConfidence:.60,minTrackingConfidence:.55,
      });
    })
      .then(model=>{tracker=model;return model;})
      .catch((error:unknown)=>{loadTracker=null;throw error;});
  }
  return loadTracker;
}

function stopCamera() {
  setupId++;
  if(wakeLock) void wakeLock.release().catch(()=>{});
  wakeLock=null;
  if(cameraStream) for(const track of cameraStream.getTracks()) track.stop();
  video.pause();
  video.srcObject=null;
  cameraStream=null;
  app.dataset.live='false';
  setPhase('cover');
  startButton.disabled=false;
  startButton.firstChild!.textContent='Open camera ';
}

function errorMessage(error:unknown) {
  if(error instanceof DOMException) {
    if(error.name==='NotAllowedError'||error.name==='SecurityError') return 'Camera access was blocked. Allow camera access in your browser settings, then try again.';
    if(error.name==='NotFoundError'||error.name==='OverconstrainedError') return 'No usable camera was found. Open this link in your phone’s browser.';
    if(error.name==='NotReadableError'||error.name==='AbortError') return 'The camera is in use. Close the other camera app or tab, then try again.';
  }
  return 'The camera or hand tracking could not start. Open the HTTPS link in Safari or Chrome and try again.';
}

startButton.addEventListener('click',async()=>{
  if(!art||!effects||startButton.disabled) return;
  errorBox.hidden=true;
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia) {
    errorBox.textContent='Camera access requires HTTPS. Open your deployed link in Safari or Chrome.';
    errorBox.hidden=false;
    return;
  }
  startButton.disabled=true;
  startButton.firstChild!.textContent='Starting camera ';
  const attempt=++setupId;
  askForMotion();
  sound.unlock();
  try {
    const stream=await navigator.mediaDevices.getUserMedia(cameraSettings);
    if(setupId!==attempt) { stream.getTracks().forEach(track=>track.stop());return; }
    cameraStream=stream;
    const track=stream.getVideoTracks()[0];
    video.dataset.mirror=String(track.getSettings().facingMode==='user');
    video.srcObject=stream;
    await video.play();
    if(setupId!==attempt) return;
    await getTracker();
    if(setupId!==attempt) return;
    track.addEventListener('ended',()=>{
      if(setupId!==attempt) return;
      stopCamera();
      errorBox.textContent='The camera disconnected. Tap Open camera to start again.';
      errorBox.hidden=false;
    },{once:true});
    app.dataset.live='true';
    setPhase('palm');
    void keepScreenOn();
  } catch(error) {
    if(setupId!==attempt) return;
    stopCamera();
    errorBox.textContent=errorMessage(error);
    errorBox.hidden=false;
  }
});

function findPalm(now:number) {
  if(!tracker||now<nextDetection||video.readyState<2||video.currentTime===lastVideoTime) return;
  nextDetection=now+(phase==='palm'||phase==='appear'?83:120);
  lastVideoTime=video.currentTime;
  const result=tracker.detectForVideo(video,now);
  const landmarks=result.landmarks[0];
  const mirrored=video.dataset.mirror==='true';
  const point=landmarks ? fingerRub(landmarks,video.videoWidth,video.videoHeight,
    screenWidth,screenHeight,mirrored) : null;
  const glitter=rub.sample(point,now);
  if(glitter) effects?.sparkle(glitter,runningTime,calm.matches);
  if(phase!=='palm'&&phase!=='appear') return;
  const open=landmarks&&openPalm(landmarks,result.handedness[0]?.[0]?.categoryName);
  if(!open) {
    sinceOpen=null;
    openFrames=0;
    return;
  }
  if(now-lastHandSeen>700) {
    sinceOpen=null;
    openFrames=0;
  }
  lastHandSeen=now;
  openFrames++;
  const target=screenPalm(landmarks,video.videoWidth,video.videoHeight,screenWidth,screenHeight,
    mirrored);
  if(!anchorReady) {
    anchor=target;
    anchorReady=true;
  } else {
    anchor.x+=(target.x-anchor.x)*.34;
    anchor.y+=(target.y-anchor.y)*.34;
    anchor.scale+=(target.scale-anchor.scale)*.25;
  }
  if(phase!=='palm') return;
  sinceOpen??=now;
  if(openFrames>=3&&now-sinceOpen>=260) {
    setPhase('appear');
  }
}

followButton.addEventListener('click',askForMotion);
element('again').addEventListener('click',()=>{
  if(phase==='end') setPhase('count');
});
element('end').addEventListener('click',stopCamera);
element('finish').addEventListener('click',stopCamera);
window.addEventListener('pagehide',stopCamera);
document.addEventListener('visibilitychange',()=>{
  lastFrame=performance.now();
  if(document.hidden) sound.stop();
  else if(cameraStream&&!sound.muted) sound.unlock();
  void keepScreenOn();
});

function frame(now:number) {
  const dt=document.hidden?0:Math.max(0,(now-lastFrame)/1000);
  lastFrame=now;
  runningTime+=dt;
  const hasHeading=sensorHeading!==null&&baseHeading!==null&&!motionDenied;
  const turn=sensorHeading!==null&&baseHeading!==null ? angleDelta(sensorHeading,baseHeading) : 0;
  const wasVisible=londonOnScreen;
  if(londonPhases.has(phase)) londonOnScreen=hasHeading&&rightWindow(turn,londonOnScreen);
  if(!londonPhases.has(phase)||(wasVisible&&londonOnScreen)) phaseTime+=dt;
  if(phase!=='cover'&&!document.hidden) {
    try {
      findPalm(now);
    } catch(error) {
      if(tracker) tracker.close();
      tracker=null;
      loadTracker=null;
      stopCamera();
      const message=error instanceof Error ? error.message : String(error);
      errorBox.textContent=/webgl/i.test(message)
        ? 'Palm tracking needs browser graphics support. Open this link in Safari or Chrome on your phone.'
        : 'Hand tracking stopped. Tap Open camera to restart.';
      errorBox.hidden=false;
    }
  }
  if(phase==='appear'&&phaseTime>2.50) setPhase('ride');
  if(phase==='ride'&&phaseTime>2.78) setPhase('turn');
  if(phase==='turn') {
    if(hasHeading&&rightWindow(turn,false)) {
      londonOnScreen=true;
      setPhase('arrive');
    } else {
      const motionUnavailable=motionDenied||!hasHeading&&phaseTime>4;
      followButton.hidden=!motionUnavailable||typeof (window.DeviceOrientationEvent as MotionConstructor|undefined)?.requestPermission!=='function';
      const turnHint=motionUnavailable
        ? 'Enable motion access in your phone browser and hold your phone upright.'
        : turn>82 ? 'Turn slightly left to find London.' : 'Turn your phone to the right to find London.';
      if(hint.textContent!==turnHint) hint.textContent=turnHint;
    }
  }
  const inLondon=londonPhases.has(phase);
  const visible=inLondon&&londonOnScreen;
  if(inLondon) {
    const lookHint=visible?'':turn>82?'Turn slightly left to find London.':'Turn right again to find London.';
    if(hint.textContent!==lookHint) hint.textContent=lookHint;
    if(app.dataset.london!==String(visible)) app.dataset.london=String(visible);
  }
  if(phase==='arrive'&&phaseTime>=6.25) setPhase('count');
  if(phase==='count') {
    if(phaseTime>=3) setPhase('show');
    else {
      const number=Math.ceil(3-phaseTime);
      if(number!==previousCountdown) {
        countdown.textContent=String(number);
        previousCountdown=number;
        if(londonOnScreen) sound.cue(number===1);
      }
    }
  }
  if(phase==='show') {
    if(phaseTime>=46&&!announced) {
      announced=true;
      element('accessible-greeting').textContent='Happy New Year'+(recipient?', '+recipient:' 2027')+'!';
    }
    if(phaseTime>=SHOW_SECONDS) setPhase('end');
  }
  countdown.hidden=phase!=='count'||!visible;
  element('after-show').hidden=phase!=='end'||!visible;
  sound.sync(phase==='show'&&visible&&!document.hidden?phaseTime:null);
  const view:Parameters<Art['render']>[0]={
    phase:phase==='turn'||inLondon&&!visible?'palm':phase,elapsed:phaseTime,time:runningTime,direction:1,palm:anchor,
    turn:visible?turn-48:0,
    calm:calm.matches,
  };
  art?.render(view);
  effects?.render(view);
  requestAnimationFrame(frame);
}
if(art&&effects) requestAnimationFrame(frame);
