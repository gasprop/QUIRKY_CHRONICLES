import { describe, expect, it } from 'vitest';
import { mergeLibraryPlaylists } from './account';
import { playlistFingerprint, type Playlist } from './prefs';

const local = (p: Partial<Playlist> & { id: string }): Playlist[] => [
  { name: 'Held on this device', slugs: [], ...p },
];
/** A copy this device has already agreed with the account about. */
const inStep = (p: Partial<Playlist> & { id: string }): Playlist[] => {
  const [copy] = local(p);
  return [{ ...copy, synced: playlistFingerprint(copy) }];
};
const server = (p: Partial<Playlist> & { id: string; serverId?: string }) => ({ name: 'Night drive', slugs: [], ...p });

describe('library sync', () => {
  it('brings a pin across from the account, so it follows the listener to another device', () => {
    const [merged] = mergeLibraryPlaylists(
      inStep({ id: 'a', name: 'Night drive' }),
      [server({ id: 'a', serverId: 'srv-1', pinnedAt: 1700000000000, updatedAt: 2000 })],
    );
    expect(merged.pinnedAt).toBe(1700000000000);
    expect(merged.pub).toBe('srv-1');
  });

  it('lets an un-pin made elsewhere stick, instead of re-pinning from the local copy', () => {
    const [merged] = mergeLibraryPlaylists(
      inStep({ id: 'a', pinnedAt: 1700000000000 }),
      [server({ id: 'a', updatedAt: 2000 })],
    );
    expect(merged.pinnedAt).toBeUndefined();
  });

  it('keeps a pin made here until it has been pushed', () => {
    const [merged] = mergeLibraryPlaylists(
      local({ id: 'a', pinnedAt: 1700000000000, synced: 'stale' }),
      [server({ id: 'a', updatedAt: 9999999999999 })],
    );
    expect(merged.pinnedAt).toBe(1700000000000);
  });

  it('keeps a rename this device has not pushed, even when the account’s copy is stamped later', () => {
    // The reported bug: a playlist renamed in the installed app came back under its old name
    // after the account's copy was pulled into a browser tab. A clock comparison loses this;
    // "this copy changed since we last agreed" cannot.
    const [merged] = mergeLibraryPlaylists(
      local({ id: 'a', name: 'Late night drive', updatedAt: 1000, synced: 'the-name-before' }),
      [server({ id: 'a', name: 'Night drive', updatedAt: 9000 })],
    );
    expect(merged.name).toBe('Late night drive');
    expect(merged.synced).toBe('the-name-before');
  });

  it('keeps a copy written before any sync stamp existed, rather than adopting the account’s', () => {
    // A window running an older build sees no `synced` at all. Its copy is still the one the
    // listener is looking at, so it is the one that survives and travels up.
    const [merged] = mergeLibraryPlaylists(
      local({ id: 'a', name: 'Renamed here', updatedAt: 1 }),
      [server({ id: 'a', name: 'Old name', updatedAt: 9000 })],
    );
    expect(merged.name).toBe('Renamed here');
  });

  it('takes the account’s name and songs once this device is in step, and keeps playlists it has never heard of', () => {
    const merged = mergeLibraryPlaylists(
      [...inStep({ id: 'a', name: 'Old name' }), ...local({ id: 'b', name: 'Only here', pinnedAt: 5, updatedAt: 1 })],
      [server({ id: 'a', name: 'New name', slugs: ['song-1'], updatedAt: 2000 })],
    );
    expect(merged.map((p) => [p.id, p.name, p.slugs, p.pinnedAt])).toEqual([
      ['a', 'New name', ['song-1'], undefined],
      ['b', 'Only here', [], 5],
    ]);
  });

  it('does not bring back a playlist that is in the trash', () => {
    // the reported bug: delete a playlist, reload, and the account's copy puts it back
    const merged = mergeLibraryPlaylists(
      [],
      [server({ id: 'a', name: 'Night drive', updatedAt: 2000 }), server({ id: 'b', name: 'Kept' })],
      ['a'],
    );
    expect(merged.map((p) => p.id)).toEqual(['b']);
  });

  it('keeps a playlist the account has never seen, even with a trash beside it', () => {
    const merged = mergeLibraryPlaylists(
      local({ id: 'c', name: 'Made here' }),
      [server({ id: 'a', updatedAt: 2000 })],
      ['a'],
    );
    expect(merged.map((p) => p.id)).toEqual(['c']);
  });

  it('marks what it adopted as in step, so the next pull is quiet', () => {
    const [adopted] = mergeLibraryPlaylists(inStep({ id: 'a' }), [server({ id: 'a', updatedAt: 2000 })]);
    expect(adopted.synced).toBe(playlistFingerprint(adopted));
  });
});

describe('playlist fingerprint', () => {
  it('covers the fields the account keeps, and nothing else', () => {
    const base: Playlist = { id: 'a', name: 'Night drive', slugs: ['s1'], cover: 'art:lake-sunrise' };
    expect(playlistFingerprint({ ...base, updatedAt: 1 })).toBe(playlistFingerprint({ ...base, updatedAt: 2 }));
    expect(playlistFingerprint(base)).not.toBe(playlistFingerprint({ ...base, name: 'Day drive' }));
    expect(playlistFingerprint(base)).not.toBe(playlistFingerprint({ ...base, slugs: ['s1', 's2'] }));
    expect(playlistFingerprint(base)).not.toBe(playlistFingerprint({ ...base, cover: 'collage' }));
    expect(playlistFingerprint(base)).not.toBe(playlistFingerprint({ ...base, pinnedAt: 1700000000000 }));
    expect(playlistFingerprint(base)).not.toBe(playlistFingerprint({ ...base, visibility: 'private' }));
  });

  it('treats an absent visibility and an explicit public one as the same copy', () => {
    const base: Playlist = { id: 'a', name: 'Night drive', slugs: [] };
    expect(playlistFingerprint(base)).toBe(playlistFingerprint({ ...base, visibility: 'public' }));
  });
});
