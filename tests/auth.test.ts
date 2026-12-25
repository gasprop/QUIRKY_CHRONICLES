import { describe, expect, it } from 'vitest';
// @ts-expect-error — the API modules are plain JS and sit outside the app tsconfig
import * as imported from '../api/_db.js';

const backend = imported as unknown as {
  hashPassword: (pw: string) => string;
  verifyPassword: (pw: string, stored: string) => boolean;
  makeCode: () => string;
  normalizeCode: (s: unknown) => string;
  formatCode: (raw: string) => string;
  signToken: (uid: string) => string;
  verifyToken: (t: string | null) => string | null;
  avatarIndexFor: (u: string) => number;
};

describe('passwords', () => {
  it('hash and verify round-trip; wrong passwords fail', () => {
    const stored = backend.hashPassword('correct horse battery');
    expect(stored).toMatch(/^scrypt:/);
    expect(backend.verifyPassword('correct horse battery', stored)).toBe(true);
    expect(backend.verifyPassword('wrong password', stored)).toBe(false);
    expect(backend.verifyPassword('correct horse battery', 'garbage')).toBe(false);
  });
  it('salts every hash differently', () => {
    expect(backend.hashPassword('same-password')).not.toBe(backend.hashPassword('same-password'));
  });
});

describe('login codes', () => {
  it('are 8 characters formatted XXX-XXXXX', () => {
    for (let i = 0; i < 50; i++) expect(backend.makeCode()).toMatch(/^[A-Z0-9]{3}-[A-Z0-9]{5}$/);
  });
  it('normalize and format round-trip', () => {
    expect(backend.normalizeCode('k7q-9bx2m')).toBe('K7Q9BX2M');
    expect(backend.formatCode(backend.normalizeCode('k7q 9bx 2m'))).toBe('K7Q-9BX2M');
    expect(backend.normalizeCode('K7Q-9BX2M')).toBe('K7Q9BX2M');
  });
});

describe('session tokens', () => {
  it('round-trip the user id', () => {
    const token = backend.signToken('66f1a2b3c4d5e6f7a8b9c0d1');
    expect(backend.verifyToken(token)).toBe('66f1a2b3c4d5e6f7a8b9c0d1');
  });
  it('reject tampered and empty tokens', () => {
    const token = backend.signToken('user-1');
    expect(backend.verifyToken(`${token}x`)).toBeNull();
    expect(backend.verifyToken(null)).toBeNull();
    expect(backend.verifyToken('')).toBeNull();
  });
});

describe('avatars', () => {
  it('are stable; ordinary accounts never land on the reserved rhino (index 28)', () => {
    expect(backend.avatarIndexFor('aryan')).toBe(backend.avatarIndexFor('aryan'));
    for (const name of ['aryan', 'meera', 'x_1', 'long-username-99']) {
      const i = backend.avatarIndexFor(name);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(28);
    }
  });
  it('the official username always gets the rhino', () => {
    const prev = process.env.OFFICIAL_USERNAME;
    process.env.OFFICIAL_USERNAME = 'thatonearyan';
    try {
      expect(backend.avatarIndexFor('thatonearyan')).toBe(28);
      expect(backend.avatarFor({ username: 'thatonearyan', avatar: 3 })).toBe(28);
      expect(backend.avatarFor({ username: 'someone', avatar: 28 })).not.toBe(28);
      expect(backend.avatarFor({ username: 'someone', avatar: 5 })).toBe(5);
    } finally {
      if (prev === undefined) delete process.env.OFFICIAL_USERNAME;
      else process.env.OFFICIAL_USERNAME = prev;
    }
  });
});
