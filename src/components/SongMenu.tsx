import { useState } from 'react';
import { removeOffline, saveOffline } from '../lib/offline';
import { requireAccount } from '../lib/account';
import { createPlaylist, playlists, saved, updatePlaylist } from '../lib/prefs';
import { addLast, addNext } from '../lib/queue';
import type { Song } from '../lib/types';
import { menu, shareSong, toast } from '../lib/ui';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

export function SongMenu({ songs, updatedAt }: { songs: Song[]; updatedAt: string }) {
  const open = menu.use();
  const lists = playlists.use();
  const kept = saved.use();
  const [name, setName] = useState('');
  const [progress, setProgress] = useState<{ slug: string; done: number } | null>(null);
  const song = songs.find((s) => s.slug === open?.slug);
  if (!open || !song) return null;
  const close = () => menu.set(null);
  const then = (run: () => void) => () => { close(); run(); };

  const offline = async () => {
    if (kept[song.slug]) { await removeOffline(song.slug); toast('Removed from this device'); return; }
    setProgress({ slug: song.slug, done: 0 });
    try {
      await saveOffline(song, updatedAt, (done) => setProgress({ slug: song.slug, done }));
      toast(`Saved “${song.title}” for offline`);
    } catch (e) {
      toast(`Couldn’t save it: ${(e as Error).message}`);
    }
    setProgress(null);
  };
  const busy = progress?.slug === song.slug;

  return (
    <Sheet title={song.title} onClose={close}>
      <div className="menu">
        <button onClick={then(() => { addNext(song.slug); toast('Plays next'); })}><Icon name="next" size={18} />Play next</button>
        <button onClick={then(() => { addLast(song.slug); toast('Added to the queue'); })}><Icon name="queue" size={18} />Add to queue</button>
        <button disabled={busy} onClick={() => void offline()}>
          <Icon name="files" size={18} />{busy ? `Saving… ${Math.round(progress.done * 100)}%` : kept[song.slug] ? 'Remove download' : 'Save for offline'}
        </button>
        <button onClick={then(() => void shareSong(song, open.at?.()))}><Icon name="share" size={18} />Share</button>
        {open.extras.map((x) => <button key={x.label} onClick={then(x.run)}><Icon name={x.icon} size={18} />{x.label}</button>)}
      </div>
      <h3>Playlists</h3>
      {lists.map((l) => (
        <label key={l.id} className="check">
          <input type="checkbox" checked={l.slugs.includes(song.slug)}
            onChange={(e) => {
              if (e.target.checked && !requireAccount()) return;
              updatePlaylist(l.id, (p) => ({ ...p, slugs: e.target.checked ? [...p.slugs, song.slug] : p.slugs.filter((s) => s !== song.slug) }));
            }} />
          {l.name}
        </label>
      ))}
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; if (!requireAccount()) return; createPlaylist(name, song.slug); toast(`Added to ${name.trim()}`); setName(''); }}>
        <input type="text" placeholder="New playlist name" aria-label="New playlist name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <button className="btn" disabled={!name.trim()}>Create</button>
      </form>
    </Sheet>
  );
}
