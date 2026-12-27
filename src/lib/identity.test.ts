import { describe, expect, it } from 'vitest';
import { IDENTITY, primaryEmail } from './identity';

describe('who the site says runs it', () => {
  it('names one person, spelled one way', () => {
    expect(IDENTITY.name).toBe('Aryan');
    expect(IDENTITY.role).toBe('Founder');
    expect(IDENTITY.name).not.toMatch(/\s/);
  });

  it('gives at least one address that looks like an address, and a primary one', () => {
    expect(IDENTITY.emails.length).toBeGreaterThan(0);
    for (const mail of IDENTITY.emails) expect(mail).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i);
    expect(IDENTITY.emails).toContain(primaryEmail());
  });

  it('dates the start', () => {
    expect(IDENTITY.foundingDate).toMatch(/^\d{4}$/);
  });

  it('keeps the words free of em dashes', () => {
    expect(JSON.stringify(IDENTITY)).not.toMatch(/[\u2014\u2013]/);
  });

  it('describes the person, not the website', () => {
    expect(IDENTITY.description).toContain('Aryan');
    expect(IDENTITY.description).toContain('founder');
  });
});
