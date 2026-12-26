import { describe, expect, it } from 'vitest';
import { mergeLibraryPlaylists } from './account';
import type { Playlist } from './prefs';

const local = (p: Partial<Playlist> & { id: string }): Playlist[] => [
  { name: 'Held on this device', slugs: [], ...p },
];

describe('library sync', () => {
  it('brings a pin across from the account, so it follows the listener to another device', () => {
    const [merged] = mergeLibraryPlaylists(
      local({ id: 'a', name: 'Night drive', updatedAt: 1000 }),
      [{ id: 'a', name: 'Night drive', slugs: [], serverId: 'srv-1', pinnedAt: 1700000000000, updatedAt: 2000 }],
    );
    expect(merged.pinnedAt).toBe(1700000000000);
    expect(merged.pub).toBe('srv-1');
  });

  it('lets an un-pin made elsewhere stick, instead of re-pinning from the local copy', () => {
    const [merged] = mergeLibraryPlaylists(
      local({ id: 'a', pinnedAt: 1700000000000, updatedAt: 1000 }),
      [{ id: 'a', name: 'Night drive', slugs: [], updatedAt: 2000 }],
    );
    expect(merged.pinnedAt).toBeUndefined();
  });

  it('keeps a pin made here while offline, until it has been pushed', () => {
    const [merged] = mergeLibraryPlaylists(
      local({ id: 'a', pinnedAt: 1700000000000, updatedAt: 3000 }),
      [{ id: 'a', name: 'Night drive', slugs: [], updatedAt: 2000 }],
    );
    expect(merged.pinnedAt).toBe(1700000000000);
  });

  it('takes the account’s newer name and songs, and keeps playlists it has never heard of', () => {
    const merged = mergeLibraryPlaylists(
      [...local({ id: 'a', name: 'Old name', updatedAt: 1000 }), ...local({ id: 'b', name: 'Only here', pinnedAt: 5, updatedAt: 1 })],
      [{ id: 'a', name: 'New name', slugs: ['song-1'], updatedAt: 2000 }],
    );
    expect(merged.map((p) => [p.id, p.name, p.slugs, p.pinnedAt])).toEqual([
      ['a', 'New name', ['song-1'], undefined],
      ['b', 'Only here', [], 5],
    ]);
  });
});
