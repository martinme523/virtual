export class ShowAudio {
  private context:AudioContext|null=null;
  private master:GainNode|null=null;
  private score:AudioBuffer|null=null;
  private burst:AudioBuffer|null=null;
  private track:AudioBufferSourceNode|null=null;
  private effects=new Set<AudioBufferSourceNode>();
  private scoreFinished=false;
  muted=false;

  unlock() {
    if(!this.context) {
      if(typeof AudioContext==='undefined') return;
      try {
        const context=new AudioContext();
        const master=context.createGain();
        const limiter=context.createDynamicsCompressor();
        limiter.threshold.value=-8;
        limiter.ratio.value=7;
        master.gain.value=this.muted?0:0.82;
        master.connect(limiter).connect(context.destination);
        this.context=context;
        this.master=master;
        void this.load('soundtrack.mp3').then(buffer=>{this.score=buffer;});
        void this.load('fireworks.mp3').then(buffer=>{this.burst=buffer;});
      } catch {
        return;
      }
    }
    void this.context.resume().catch(()=>{});
  }

  private async load(file:string) {
    try {
      const response=await fetch(new URL('audio/'+file,document.baseURI));
      if(response.ok&&this.context) return await this.context.decodeAudioData(await response.arrayBuffer());
    } catch {
      // A missing or undecodable clip does not interrupt the camera experience.
    }
    return null;
  }

  setMuted(value:boolean) {
    this.muted=value;
    const context=this.context;
    if(context&&this.master) this.master.gain.setTargetAtTime(value?0:0.82,context.currentTime,.035);
  }

  stop() {
    if(this.track) {
      const source=this.track;
      this.track=null;
      source.stop();
    }
    for(const effect of this.effects) effect.stop();
    this.effects.clear();
  }

  startShow() {
    this.stop();
    this.scoreFinished=false;
  }

  sync(showTime:number|null) {
    if(showTime===null) {
      if(this.track||this.effects.size) this.stop();
      return;
    }
    const context=this.context;
    if(!context||context.state!=='running'||!this.master||!this.score||this.track||this.scoreFinished) return;
    if(showTime>=this.score.duration) {
      this.scoreFinished=true;
      return;
    }
    const source=context.createBufferSource();
    const gain=context.createGain();
    const now=context.currentTime;
    const end=now+Math.min(this.score.duration,60)-showTime;
    if(end<=now) return;
    const fadeStart=Math.max(now+.06,end-.75);
    gain.gain.setValueAtTime(0,now);
    if(end>now+.09) {
      gain.gain.linearRampToValueAtTime(.56,now+.06);
      gain.gain.setValueAtTime(.56,fadeStart);
    }
    gain.gain.linearRampToValueAtTime(0,end);
    source.buffer=this.score;
    source.connect(gain).connect(this.master);
    source.onended=()=>{
      if(this.track!==source) return;
      this.track=null;
      this.scoreFinished=true;
    };
    this.track=source;
    source.start(now,showTime);
    source.stop(end);
  }

  fire(pan:number) {
    const context=this.context;
    if(this.muted||!context||context.state!=='running'||!this.master||!this.burst||this.effects.size>=5) return;
    const source=context.createBufferSource();
    const gain=context.createGain();
    const stereo=context.createStereoPanner();
    source.buffer=this.burst;
    source.playbackRate.value=.86+Math.random()*.24;
    gain.gain.value=.24;
    stereo.pan.value=Math.max(-.8,Math.min(.8,pan));
    source.connect(gain).connect(stereo).connect(this.master);
    this.effects.add(source);
    source.onended=()=>{this.effects.delete(source);};
    source.start();
  }

  cue(last:boolean) {
    const context=this.context;
    if(this.muted||!context||context.state!=='running'||!this.master) return;
    const bell=context.createOscillator();
    const gain=context.createGain();
    const now=context.currentTime;
    bell.type='sine';
    bell.frequency.value=last?720:500;
    gain.gain.setValueAtTime(.0001,now);
    gain.gain.exponentialRampToValueAtTime(.09,now+.015);
    gain.gain.exponentialRampToValueAtTime(.0001,now+.24);
    bell.connect(gain).connect(this.master);
    bell.start(now);
    bell.stop(now+.25);
  }
}
