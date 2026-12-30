import {Cover} from './Cover';
import {dragRow} from './reorder';
import { clearQueue,moveQueue, removeQueued, upcoming, useQueue } from '../lib/queue';
import type { Song } from '../lib/types';
import { AutoNext } from './EndCard';
import { Sheet } from './Sheet';

export function QueuePanel({ songs, current, onPlay, onClose }: { songs: Song[]; current: Song; onPlay: (slug: string) => void; onClose: () => void }) {
  const q = useQueue();
  const bySlug = new Map(songs.map((s) => [s.slug, s]));
  const row = (slug: string, key: string, remove?: () => void) => {
    const s = bySlug.get(slug);
    return s && (
      <li key={key}>
        {remove&&<button className="icon grip" aria-label={'Reorder '+s.title} onPointerDown={e=>dragRow(e,moveQueue)}>⠿</button>}
        <Cover slug={slug} index={songs.indexOf(s)} stem={s.stem}/>
        <button className="who" onClick={() => onPlay(slug)}><strong>{s.title}</strong><small>{s.artist}</small></button>
        {remove && <button className="icon" aria-label={`Remove ${s.title} from queue`} onClick={remove}>✕</button>}
      </li>
    );
  };
  const next = upcoming(q, current.slug, songs.map((s) => s.slug));
  return (
    <Sheet title="Queue" onClose={onClose}>
      <AutoNext />{q.source&&<p>Playing from <b>{q.source}</b></p>}
      <h3>Now playing</h3>
      <p className="who"><strong>{current.title}</strong><small>{current.artist}</small></p>
      {q.upNext.length > 0 && <><div className="row"><h3>Your queue</h3><button className="btn ghost" onClick={clearQueue}>Clear queue</button></div><ul className="rows">{q.upNext.map((s, i) => row(s, `q${i}`, () => removeQueued(i)))}</ul></>}
      <h3>{q.shuffle ? 'Next, shuffled' : 'Next up'}</h3>
      {next.length ? <ul className="rows">{next.map((s) => row(s, s))}</ul> : <p className="muted">Nothing after this. Turn on repeat or add songs to the queue.</p>}
    </Sheet>
  );
}
