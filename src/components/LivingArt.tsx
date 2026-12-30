import { useEffect, useRef, useState } from 'react';
import { bands, liveSamples } from '../audio/output';
import type { Engine } from '../audio/engine';
import type { Art } from '../lib/art';
import { artIntensity, artStyle, type ArtStyle } from '../lib/prefs';
import { useFrame } from './hooks';
import { reduced } from './motion';

const circle = Math.PI * 2;
const steps = Array.from({length:120},(_,i)=>[Math.cos(i*circle/120),Math.sin(i*circle/120)]);
const ease = (a:number,b:number,dt:number,ms:number) => a+(b-a)*(1-Math.exp(-dt/ms));

export function ArtworkControls(){
  const style=artStyle.use(), strength=artIntensity.use();
  return <>
    <label className="setting-row">Visual style
      <select value={style} onChange={e=>artStyle.set(e.target.value as ArtStyle)}>
        <option value="both">Waves + lighting</option>
        <option value="rings">Circular waves</option>
        <option value="light">Lighting only</option>
      </select>
    </label>
    <label className="setting-row">Intensity
      <input aria-label="Artwork intensity" type="range" min="0" max="100" value={strength} onChange={e=>artIntensity.set(+e.target.value)}/>
      <output>{strength}%</output>
    </label>
  </>;
}

// The print stays still. Only the transparent waveform layer is redrawn.
export function LivingArt({ engine, art, peaks }: { engine: Engine; art: Art; peaks: number[] | null }) {
  const low = useRef<HTMLSpanElement>(null), high = useRef<HTMLSpanElement>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const [calm,setCalm]=useState(reduced);
  const style=artStyle.use(), intensity=artIntensity.use()/100;
  const rings=style!=='light', lights=style!=='rings';
  const active=engine.playing&&!calm&&intensity>0;
  const state=useRef({bass:0,voice:0,other:0,usual:0,spin:0,last:0,start:0,hit:0,primed:0,above:false,
    pulses:[] as {born:number;energy:number}[]});
  useEffect(()=>{
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const sync=()=>setCalm(motion.matches);
    motion.addEventListener('change',sync);
    return ()=>motion.removeEventListener('change',sync);
  },[]);
  useEffect(()=>{
    const el=canvas.current;
    if(!el)return;
    const resize=new ResizeObserver(([entry])=>{
      const {width,height}=entry.contentRect;
      if(!width||!height)return;
      const scale=Math.min(devicePixelRatio,1280/Math.max(width,height));
      el.width=Math.round(width*scale);
      el.height=Math.round(height*scale);
    });
    resize.observe(el);
    return ()=>resize.disconnect();
  },[rings]);

  useFrame(()=>{
    const st=state.current, el=canvas.current;
    if(!active){
      st.pulses.length=0;
      st.bass=st.voice=st.other=st.usual=st.last=st.start=st.primed=st.hit=0;
      st.above=false;
      if(low.current)low.current.style.opacity='0';
      if(high.current)high.current.style.opacity='0';
      if(el)el.getContext('2d')?.clearRect(0,0,el.width,el.height);
      return;
    }
    const now=performance.now(),dt=Math.min(50,now-(st.last||now));
    if(!st.start)st.start=now;
    st.last=now;
    const t=engine.position();
    let bass=0,drums=0,voice=0,other=0,offset=0,gain=1;
    let samples:Float32Array|undefined;
    const tracks=engine.tracks();
    if(tracks.length){
      for(const track of tracks){
        if(!track.gain)continue;
        const data=track.buffer.getChannelData(0);
        const from=Math.max(0,Math.floor(t*track.buffer.sampleRate));
        let power=0;
        for(let i=from;i<from+1024&&i<data.length;i+=8)power+=data[i]*data[i];
        const energy=Math.min(1,Math.sqrt(power/128)*4*track.gain);
        if(track.name==='bass')bass=energy;
        else if(track.name==='drums')drums=energy;
        else if(track.name==='vocals'){voice=energy;samples=data;offset=from;gain=track.gain}
        else other=Math.max(other,energy);
      }
    }else{
      const [b,d,v,g,h]=bands();
      bass=b;drums=d;voice=v;other=Math.max(g,h);
      if(rings)samples=liveSamples();
      if(!bass&&!voice&&peaks?.length&&engine.duration){
        bass=peaks[Math.floor(t/engine.duration*peaks.length)]??0;
        drums=bass;voice=bass*.5;
      }
    }
    const attack=Math.min(1,(now-st.start)/360)*intensity;
    st.bass=ease(st.bass,Math.max(bass,drums),dt,105);
    st.voice=ease(st.voice,voice,dt,80);
    st.other=ease(st.other,other,dt,145);
    if(low.current)low.current.style.opacity=(st.bass*attack).toFixed(3);
    if(high.current)high.current.style.opacity=(Math.max(st.voice,st.other*.55)*attack).toFixed(3);
    if(!el)return;
    const g=el.getContext('2d');
    if(!g)return;
    const w=el.width,h=el.height,cx=w/2,cy=h/2,r=Math.min(w,h)*.30;
    g.clearRect(0,0,w,h);
    // Each track mounts a fresh detector. Seed it with the opening sound so
    // an already-loud intro cannot look like a drum hit against silence.
    if(!st.primed && drums>.06){
      st.primed=now;
      st.usual=drums;
    }
    const above=drums>.06 && drums>st.usual*1.25;
    if(above && !st.above && st.primed && now-st.primed>900 && now-st.hit>155){
      st.hit=now;
      st.pulses.push({born:now,energy:Math.min(1,drums*1.6)});
    }
    st.above=above;
    st.usual=ease(st.usual,drums,dt,195);
    while(st.pulses.length && now-st.pulses[0].born>900)st.pulses.shift();
    g.strokeStyle=art.light;
    for(const pulse of st.pulses){
      const age=(now-pulse.born)/900;
      g.globalAlpha=attack*(1-age)*pulse.energy*.34;
      g.lineWidth=1+r*.046*pulse.energy*(1-age);
      g.beginPath();g.arc(cx,cy,r*(.6+age*2.2),0,circle);g.stroke();
    }
    if(st.voice>.01||st.bass>.01||st.other>.01){
      g.beginPath();
      const base=1+st.voice*.17+st.bass*.08;
      for(let i=0;i<steps.length;i++){
        const [x,y]=steps[i];
        const sample=(samples?.[offset+i*8]??0)*gain;
        const radius=r*(base+Math.max(-.36,Math.min(.36,sample*1.2))*intensity);
        if(i)g.lineTo(cx+radius*x,cy+radius*y);else g.moveTo(cx+radius*x,cy+radius*y);
      }
      g.closePath();
      g.globalAlpha=attack*Math.min(.48,.17+st.voice*.6);
      g.lineJoin='round';g.lineWidth=Math.max(1.5,r*.017);g.stroke();
    }
    st.spin+=dt*(.00012+st.other*.001);
    g.fillStyle=art.light;
    g.globalAlpha=Math.min(.46,st.other*1.25)*attack;
    g.beginPath();
    for(let i=0;i<36;i++){
      const angle=st.spin*(i%2?1.4:-1)+i*2.4;
      const distance=r*(1.25+((i*37)%100)/110);
      const x=cx+distance*Math.cos(angle),y=cy+distance*Math.sin(angle);
      const size=1+st.other*r*.01*((i%3)+1);
      g.moveTo(x+size,y);g.arc(x,y,size,0,circle);
    }
    g.fill();
  },active);

  return <div className="living" data-style={style} data-ready role="img" aria-label="Living artwork">
    <span className="living-print" style={{backgroundImage:art.flat}}/>
    {rings&&<canvas ref={canvas} className="living-waves" aria-hidden="true"/>}
    {lights&&<><span ref={low} className="low-light"/><span ref={high} className="high-light"/></>}
  </div>;
}
