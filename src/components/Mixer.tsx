import type { Engine } from '../audio/engine';
import { titleCase } from '../lib/format';

const same = (set: ReadonlySet<string>, names: string[]) => set.size === names.length && names.every((n) => set.has(n));

export function Mixer({ engine, stems }: { engine: Engine; stems: string[] }) {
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

  return (
    <section className="panel mixer" aria-label="Mixer">
      <h2>Mixer</h2>
      <div className="presets">
        {presets.map((p) => {
          const on = same(mute, p.mute) && same(solo, p.solo);
          return (
            <button key={p.label} className={`btn ${on ? 'on' : ''}`} aria-pressed={on}
              onClick={() => preset(p.mute, p.solo, p.label === 'Full Mix' ? {} : volume)}>
              {p.label}
            </button>
          );
        })}
      </div>
      {stems.map((name) => {
        const v = volume[name] ?? 1;
        const silent = mute.has(name) || (solo.size > 0 && !solo.has(name));
        return (
          <div key={name} className={`channel stem-${name} ${silent ? 'silent' : ''}`}>
            <span className="name">{titleCase(name)}</span>
            <button className={`sm solo ${solo.has(name) ? 'on' : ''}`} aria-pressed={solo.has(name)} aria-label={`Solo ${name}`}
              onClick={() => engine.setMix(volume, mute, flip(solo, name))}>S</button>
            <button className={`sm mute ${mute.has(name) ? 'on' : ''}`} aria-pressed={mute.has(name)} aria-label={`Mute ${name}`}
              onClick={() => engine.setMix(volume, flip(mute, name), solo)}>M</button>
            <input type="range" min={0} max={1.5} step={0.01} value={v} aria-label={`${titleCase(name)} volume`}
              onChange={(e) => engine.setMix({ ...volume, [name]: Number(e.target.value) }, mute, solo)} />
            <span className="pct">{Math.round(v * 100)}%</span>
          </div>
        );
      })}
    </section>
  );
}
