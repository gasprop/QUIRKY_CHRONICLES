import { describe, expect, it } from 'vitest';
import { parseRoute } from './router';

describe('the addresses the app answers', () => {
  it('knows the page about the person', () => {
    expect(parseRoute('/about')).toEqual({ page: 'about' });
    expect(parseRoute('/about/')).toEqual({ page: 'about' });
  });

  it('does not confuse it with a profile', () => {
    expect(parseRoute('/u/about')).toEqual({ page: 'user', username: 'about' });
  });

  it('still sends unknown addresses nowhere', () => {
    expect(parseRoute('/about-us')).toEqual({ page: 'notfound' });
  });
});
