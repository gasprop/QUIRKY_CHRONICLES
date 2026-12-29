import { beforeEach, describe, expect, it } from 'vitest';

import {
  TRASH_LIMIT, createPlaylist, emptyTrash, getFavourites, history, noteHeard, playlists,
  purgeTrash, removePlaylist, restoreFromTrash, setFavourites, setLibraryOwner, setPlaylistSlugs,
  trash, updatePlaylist,
} from './prefs';

/* The browser's storage, in a Map: these tests are about what survives a sign-out and an
   account switch, which is exactly the part that lives on disk. */
const memory = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => (memory.has(k) ? memory.get(k)! : null),
    setItem: (k: string, v: string) => { memory.set(k, String(v)); },
    removeItem: (k: string) => { memory.delete(k); },
    clear: () => memory.clear(),
    key: (i: number) => [...memory.keys()][i] ?? null,
    get length() { return memory.size; },
  },
});

beforeEach(() => {
  memory.clear();
  setLibraryOwner(null);
  playlists.set([]);
  trash.set([]);
  history.set([]);
  setFavourites([]);
});

describe('the trash', () => {
  it('keeps a deleted playlist whole and takes it out of the list', () => {
    const id = createPlaylist('Night drive', 'song-1');
    setPlaylistSlugs(id, ['song-1', 'song-2']);
    playlists.set(playlists.get().map((p) => ({ ...p, cover: 'art:lake-sunrise' })));

    const removed = removePlaylist(id);
    expect(removed?.index).toBe(0);
    expect(playlists.get()).toHaveLength(0);
    const [kept] = trash.get();
    expect(kept).toMatchObject({
      id, name: 'Night drive', slugs: ['song-1', 'song-2'], cover: 'art:lake-sunrise',
    });
    expect(typeof kept.deletedAt).toBe('number');
  });

  it('brings it back, and out of the trash', () => {
    const id = createPlaylist('Night drive');
    removePlaylist(id);
    expect(restoreFromTrash(id)).toBe(id);
    expect(playlists.get().map((p) => p.id)).toEqual([id]);
    expect(trash.get()).toHaveLength(0);
  });

  it('forgets one entry for good without touching the others', () => {
    const a = createPlaylist('A');
    const b = createPlaylist('B');
    removePlaylist(a);
    removePlaylist(b);
    purgeTrash(a);
    expect(trash.get().map((t) => t.id)).toEqual([b]);
  });

  it('empties completely when asked', () => {
    removePlaylist(createPlaylist('A'));
    removePlaylist(createPlaylist('B'));
    emptyTrash();
    expect(trash.get()).toHaveLength(0);
    expect(playlists.get()).toHaveLength(0);
  });

  it('keeps the newest and drops the oldest past its limit', () => {
    for (let i = 0; i < TRASH_LIMIT + 5; i++) removePlaylist(createPlaylist(`List ${i}`));
    expect(trash.get()).toHaveLength(TRASH_LIMIT);
    expect(trash.get()[0].name).toBe(`List ${TRASH_LIMIT + 4}`);
  });

  it('restores a renamed, re-covered playlist exactly as it was', () => {
    const id = createPlaylist('Before');
    updatePlaylist(id, (p) => ({ ...p, name: 'After', cover: 'collage', visibility: 'private' }));
    const before = playlists.get()[0];
    removePlaylist(id);
    restoreFromTrash(id);
    const after = playlists.get()[0];
    expect({ ...after, updatedAt: 0 }).toEqual({ ...before, updatedAt: 0 });
  });
});

describe('one device, several accounts', () => {
  it('gives each library its own playlists and leaves the guest list alone', () => {
    const guest = createPlaylist('Guest list');
    setLibraryOwner('aryan');
    expect(playlists.get()).toHaveLength(0);
    const mine = createPlaylist('Aryan list');
    setLibraryOwner(null);
    expect(playlists.get().map((p) => p.id)).toEqual([guest]);
    setLibraryOwner('aryan');
    expect(playlists.get().map((p) => p.id)).toEqual([mine]);
  });

  it('parks a library on sign-out instead of throwing it away', () => {
    setLibraryOwner('aryan');
    const id = createPlaylist('Aryan list');
    history.set(['song-1']);
    setFavourites(['song-2']);
    setLibraryOwner(null);
    // the guest sees none of it
    expect(playlists.get()).toHaveLength(0);
    expect(history.get()).toHaveLength(0);
    expect(getFavourites().size).toBe(0);
    // signing back in finds all of it, exactly where it was left
    setLibraryOwner('aryan');
    expect(playlists.get().map((p) => p.id)).toEqual([id]);
    expect(history.get()).toEqual(['song-1']);
    expect(getFavourites().has('song-2')).toBe(true);
  });

  it('keeps listening history per account, so a second ID starts empty', () => {
    noteHeard('song-a');
    setLibraryOwner('first');
    expect(history.get()).toEqual([]);
    noteHeard('song-b');
    setLibraryOwner('second');
    expect(history.get()).toEqual([]);
    setLibraryOwner('first');
    expect(history.get()).toEqual(['song-b']);
  });

  it('trashes per account too', () => {
    setLibraryOwner('first');
    removePlaylist(createPlaylist('Only mine'));
    expect(trash.get()).toHaveLength(1);
    setLibraryOwner('second');
    expect(trash.get()).toHaveLength(0);
    setLibraryOwner('first');
    expect(trash.get()).toHaveLength(1);
  });

  it('matches usernames whatever their case', () => {
    setLibraryOwner('Aryan');
    const id = createPlaylist('Mine');
    setLibraryOwner(null);
    setLibraryOwner('aryan');
    expect(playlists.get().map((p) => p.id)).toEqual([id]);
  });
});
