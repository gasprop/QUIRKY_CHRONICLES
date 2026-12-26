import { describe, expect, it } from 'vitest';
import { mergeLibraryPlaylists } from './account';
import type { Playlist } from './prefs';

const local = (p: Partial<Playlist> & { id: string }): Playlist[] => [
  { name: 'Held on this device', slugs: [], ...p },
];

describe('library sync', () => {
  it('keeps a playlist pinned when the account’s copy comes back without a pin', () => {
    // the server stores names and songs, never the pin: a sync used to drop it every load
    const [merged] = mergeLibraryPlaylists(
      local({ id: 'a', name: 'Night drive', pinnedAt: 1700000000000 }),
      [{ id: 'a', name: 'Night drive', slugs: [], serverId: 'srv-1' }],
    );
    expect(merged.pinnedAt).toBe(1700000000000);
    expect(merged.pub).toBe('srv-1');
  });

  it('leaves a playlist that was never pinned unpinned', () => {
    const [merged] = mergeLibraryPlaylists(local({ id: 'a' }), [{ id: 'a', name: 'Quiet', slugs: [] }]);
    expect(merged.pinnedAt).toBeUndefined();
  });

  it('keeps playlists the account has never heard of, and takes the server’s names', () => {
    const merged = mergeLibraryPlaylists(
      [...local({ id: 'a', name: 'Old name' }), ...local({ id: 'b', name: 'Only here', pinnedAt: 5 })],
      [{ id: 'a', name: 'New name', slugs: ['song-1'] }],
    );
    expect(merged.map((p) => [p.id, p.name, p.pinnedAt])).toEqual([
      ['a', 'New name', undefined],
      ['b', 'Only here', 5],
    ]);
  });
});
