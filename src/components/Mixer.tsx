import {useEffect,useRef} from 'react';
import {Icon} from './Icon';
import {useFrame} from './hooks';
import type { Engine } from '../audio/engine';
import { titleCase } from '../lib/format';

const same = (set: ReadonlySet<string>, names: string[]) => set.size === names.length && names.every((n) => set.has(n));

export function Mixer({ active=true,engine, stems }: { active?:boolean;engine: Engine; stems: string[] }) {
  useEffect(()=>{
    const release=()=>engine.compare(false);
    if(!active)release();
    window.addEventListener('blur',release);
    document.addEventListener('visibilitychange',release);
    return ()=>{release();window.removeEventListener('blur',release);document.removeEventListener('visibilitychange',release)};
  },[engine,active]);
  const meters=useRef(new Map<string,HTMLElement>());
  useFrame(()=>{
    if(!active)return;
    const pos=engine.position();
    for(const {name,buffer,gain} of engine.tracks()){
      const el=meters.current.get(name);if(!el)continue;
      const samples=buffer.getChannelData(0),from=Math.floor(pos*buffer.sampleRate);
      let sum=0;
      if(engine.playing)for(let i=from;i<Math.min(samples.length,from+1024);i+=8)sum+=samples[i]**2;
      el.style.transform='scaleX('+Math.min(1,Math.sqrt(sum/128)*5*gain)+')';
    }
  },engine.playing&&active);
  const { volume, mute, solo } = engine;
  const flip = (set: ReadonlySet<string>, name: string) => {
    const next = new Set(set);
    if (!next.delete(name)) next.add(name);
    return next;
  };
  const preset = (m: string[], s: string[], vol = volume) => engine.setMix(vol, new Set(m), new Set(s));
  const has = (n: string) => stems.includes(n);

  const presets: { label: string; mute: string[]; solo: string[] }[] = [
    { label: 'Full Mix', mute: [], solo: [] },
    ...(has('vocals') ? [{ label: 'Vocals Only', mute: [], solo: ['vocals'] }] : []),
    ...(has('vocals') && has('drums') ? [{ label: 'Drums + Vocals', mute: [], solo: ['drums', 'vocals'] }] : []),
    ...(has('vocals') ? [{ label: 'Instrumental (No Vocals)', mute: ['vocals'], solo: [] }] : []),
    ...stems.filter((n) => n !== 'vocals').map((n) => ({ label: `${titleCase(n)} solo`, mute: [], solo: [n] })),
  ];

  const selected = presets.findIndex(p => p.label === 'Full Mix' ? engine.neutral : same(mute, p.mute) && same(solo, p.solo));
  const choose = (index: number) => {
    const p = presets[index];
    if (p) preset(p.mute, p.solo, index === 0 ? {} : volume);
  };
  return (
    <section className="mixer" aria-label="Mixer">
      <label className="mix-select">Preset
        <select value={selected} onChange={e => choose(Number(e.target.value))}>
          <option disabled value={-1}>Custom mix</option>
          {presets.map((p,i) => <option key={p.label} value={i}>{p.label}</option>)}
        </select>
      </label>
      <h3>Presets</h3>
      <div className="presets">
        {presets.map((p,i) => {
          const on = i === selected;
          return (
            <button key={p.label} className={`btn ${on ? 'on' : ''}`} aria-pressed={on}
              onClick={() => choose(i)}>
              {p.label}
            </button>
          );
        })}
      </div>
      <div className="mix-heading">
        <h3>Stems</h3>
        <button className="compare-mix" disabled={!engine.ready} aria-pressed={engine.comparing}
          title="Hold to hear the original mix" onPointerDown={e=>{
            if(e.button!==0)return;
            e.currentTarget.setPointerCapture(e.pointerId);
            engine.compare(true);
          }} onLostPointerCapture={()=>engine.compare(false)} onPointerUp={()=>engine.compare(false)}
          onPointerCancel={()=>engine.compare(false)} onBlur={()=>engine.compare(false)}
          onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();engine.compare(true)}}}
          onKeyUp={e=>{if(e.key===' '||e.key==='Enter')engine.compare(false)}}>
          {engine.comparing?'Original mix':'Hold original'}
        </button>
        <button className="reset-mix" disabled={engine.neutral} title="Reset stem volumes to 100% and clear mute and solo" onClick={() => preset([], [], {})}>
          <Icon name="back" size={15} /> Reset Mix
        </button>
      </div>
      {stems.map((name) => {
        const v = volume[name] ?? 1;
        const silent = mute.has(name) || (solo.size > 0 && !solo.has(name));
        return (
          <div key={name} className={`channel stem-${name} ${silent ? 'silent' : ''}`}>
            <span className="name">{titleCase(name)}<i className="meter" ref={el=>{if(el)meters.current.set(name,el);else meters.current.delete(name)}}/></span>
            <button className={`sm solo ${solo.has(name) ? 'on' : ''}`} aria-pressed={solo.has(name)} aria-label={`Solo ${name}`}
              onClick={() => engine.setMix(volume, mute, flip(solo, name))}>S</button>
            <button className={`sm mute ${mute.has(name) ? 'on' : ''}`} aria-pressed={mute.has(name)} aria-label={`Mute ${name}`}
              onClick={() => engine.setMix(volume, flip(mute, name), solo)}>M</button>
            <input type="range" title="Double-click for 100%" onDoubleClick={()=>engine.setMix({...volume,[name]:1},mute,solo)} min={0} max={1.5} step={0.01} value={v} aria-label={`${titleCase(name)} volume`}
              onChange={(e) => engine.setMix({ ...volume, [name]: Number(e.target.value) }, mute, solo)} />
            <span className="pct">{Math.round(v * 100)}%</span>
          </div>
        );
      })}
    </section>
  );
}
