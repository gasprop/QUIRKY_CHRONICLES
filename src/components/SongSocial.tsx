import { useEffect, useState } from 'react';
import { loadSongSocial, peopleCount, sinceLabel, type SongSocial as Data, type SocialPerson } from '../lib/social';
import { inApp } from '../lib/router';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { MutualMark } from './MutualMark';
import { Sheet } from './Sheet';

/** Phones get the short words, so the line stays one row under the title. */
function useNarrow() {
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 560px)').matches);
  useEffect(() => {
    const q = matchMedia('(max-width: 560px)');
    const on = () => setNarrow(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return narrow;
}

/**
 * The line under a song's credit: how many keep it, how many are on it right now, how
 * many playlists carry it. The whole line opens one sheet with the people in it.
 */
export function SongSocial({ slug, navigate }: { slug: string; navigate: (path: string) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [open, setOpen] = useState(false);
  const narrow = useNarrow();

  useEffect(() => {
    let alive = true;
    const read = () => {
      loadSongSocial(slug).then((d) => { if (alive) setData(d); }).catch(() => {});
    };
    read();
    // "here now" is worth keeping honest while the page stays open
    const id = setInterval(read, 45000);
    return () => { alive = false; clearInterval(id); };
  }, [slug]);

  if (!data) return null;
  if (!data.likes && !data.live.count && !data.playlists.count) {
    return <p className="social-line quiet">Nobody has kept this one yet.</p>;
  }

  const openIt = () => setOpen(true);

  return (
    <>
      <p className="social-line">
        {!!data.likes && (
          <button type="button" onClick={openIt}>
            <Icon name="heart" size={13} />
            {narrow ? `${data.likes} likes` : `Liked by ${data.likes}`}
          </button>
        )}
        {!!data.live.count && (
          <button type="button" onClick={openIt} className="here">
            <span className="dot" aria-hidden="true" />
            {narrow ? `${data.live.count} here` : `${peopleCount(data.live.count, 'person', 'people')} here now`}
          </button>
        )}
        {!!data.playlists.count && (
          <button type="button" onClick={openIt}>
            <Icon name="playlist" size={13} />
            in {narrow ? peopleCount(data.playlists.count, 'list', 'lists') : peopleCount(data.playlists.count, 'playlist', 'playlists')}
          </button>
        )}
      </p>

      {open && (
        <Sheet title="Around this song" onClose={() => setOpen(false)}>
          {!!data.live.count && (
            <section className="social-block">
              <h3>{peopleCount(data.live.count, 'person is', 'people are')} on it right now</h3>
              <ul className="people-list">
                {data.live.people.map((p) => (
                  <PersonRow key={p.username} person={p} navigate={navigate} close={() => setOpen(false)} />
                ))}
              </ul>
            </section>
          )}

          <section className="social-block">
            <h3>{data.likes ? `${peopleCount(data.likes, 'person keeps', 'people keep')} this` : 'Nobody has kept this yet'}</h3>
            {data.likers.people.length ? (
              <ul className="people-list">
                {data.likers.people.map((p) => (
                  <PersonRow key={p.username} person={p} navigate={navigate} close={() => setOpen(false)} showDate />
                ))}
              </ul>
            ) : null}
            {!!data.likers.hidden && (
              <p className="social-note">
                {peopleCount(data.likers.hidden, 'person keeps', 'people keep')} their name off these lists.
              </p>
            )}
          </section>

          {!!data.playlists.count && (
            <section className="social-block">
              <h3>In {peopleCount(data.playlists.count, 'playlist', 'playlists')}</h3>
              <ul className="list-rows">
                {data.playlists.items.map((p) => {
                  const href = p.mine ? `/playlist/${p.id}` : `/p/${p.serverId}`;
                  return (
                    <li key={p.serverId}>
                      <a href={href} onClick={(e) => inApp(e, () => { setOpen(false); navigate(href); })}>
                        <span className="list-who">
                          <strong>{p.name}</strong>
                          <small>{p.owner ? `@${p.owner.username}` : 'someone'} · {peopleCount(p.songs, 'song', 'songs')}</small>
                        </span>
                        <Icon name="next" size={14} />
                      </a>
                    </li>
                  );
                })}
              </ul>
              {data.playlists.count > data.playlists.items.length && (
                <p className="social-note">and {data.playlists.count - data.playlists.items.length} more.</p>
              )}
            </section>
          )}
        </Sheet>
      )}
    </>
  );
}

function PersonRow({ person, navigate, close, showDate }: {
  person: SocialPerson;
  navigate: (path: string) => void;
  close: () => void;
  showDate?: boolean;
}) {
  const href = `/u/${person.username}`;
  return (
    <li>
      <a href={href} onClick={(e) => inApp(e, () => { close(); navigate(href); })}>
        <Avatar user={person} size={30} />
        <span className="list-who">
          <strong>
            {person.name}
            {person.you && <span className="social-you">you</span>}
            {person.followsMe && !person.you && <MutualMark />}
          </strong>
          <small>@{person.username}{showDate ? ` · ${sinceLabel(person.at)}` : ''}</small>
        </span>
      </a>
    </li>
  );
}
