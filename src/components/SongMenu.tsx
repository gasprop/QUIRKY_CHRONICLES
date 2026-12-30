import { useState } from 'react';
import { BundleOptions } from './Downloads';

import { requireAccount } from '../lib/account';
import { createPlaylist, playlists, updatePlaylist } from '../lib/prefs';
import { addLast, addNext } from '../lib/queue';
import type { Song } from '../lib/types';
import { menu, shareSong, toast, editToast } from '../lib/ui';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

export function SongMenu({ songs }: { songs: Song[] }) {
  const open = menu.use();
  const lists = playlists.use();
  const [name, setName] = useState('');
  const song = songs.find((s) => s.slug === open?.slug);
  if (!open || !song) return null;
  const close = () => menu.set(null);
  const then = (run: () => void) => () => { close(); run(); };

  return (
    <Sheet title={song.title} onClose={close}>
      <div className="menu">
        <button onClick={then(() => { addNext(song.slug); toast('Plays next'); })}><Icon name="next" size={18} />Play next</button>
        <button onClick={then(() => { addLast(song.slug); toast('Added to the queue'); })}><Icon name="queue" size={18} />Add to queue</button>
        <button onClick={then(() => void shareSong(song, open.at?.()))}><Icon name="share" size={18} />Share</button>
        {open.extras.map((x) => <button key={x.label} onClick={then(x.run)}><Icon name={x.icon} size={18} />{x.label}</button>)}
      </div>
      <BundleOptions song={song} />
      <h3>Playlists</h3>
      {lists.map((l) => (
        <label key={l.id} className="check">
          <input type="checkbox" checked={l.slugs.includes(song.slug)}
            onChange={(e) => {
              if (e.target.checked && !requireAccount()) return;
              const adding=e.target.checked;
              const at=playlists.get().find(p=>p.id===l.id)?.slugs.indexOf(song.slug)??-1;
              editToast(adding?'Added to '+l.name:'Removed from '+l.name,{label:'Undo',run:()=>updatePlaylist(l.id,p=>{
                const slugs=p.slugs.filter(s=>s!==song.slug);
                if(!adding&&at>=0)slugs.splice(Math.min(at,slugs.length),0,song.slug);
                return {...p,slugs};
              })});
              updatePlaylist(l.id, (p) => ({ ...p, slugs: adding ? [...p.slugs, song.slug] : p.slugs.filter((s) => s !== song.slug) }));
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
