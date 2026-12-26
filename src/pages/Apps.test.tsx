import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AppSheet, Apps } from './Apps';

const go = () => {};

describe('the apps page as it prints', () => {
  it('cuts three tickets, each stamped and each with its own way in', () => {
    const html = renderToStaticMarkup(<Apps navigate={go} />);
    expect((html.match(/class="apps-ticket"/g) || []).length).toBe(3);
    expect((html.match(/In the press/g) || []).length).toBeGreaterThanOrEqual(3);
    for (const id of ['ios', 'android', 'mac']) expect(html).toContain(`href="/apps/${id}"`);
    expect(html).toContain('You do not have to wait');
    expect(html).toContain('No dates on this page.');
  });

  it('offers no download before there is one to offer', () => {
    const html = renderToStaticMarkup(<AppSheet id="ios" navigate={go} />);
    expect(html).not.toContain('Get it on');
    expect(html).toContain('iPhone &amp; iPad');
    expect(html).toContain('No date yet.');
  });

  it('sends an unknown app back to the three', () => {
    const html = renderToStaticMarkup(<AppSheet id="nokia" navigate={go} />);
    expect(html).toContain('That app is not in the press');
    expect(html).toContain('href="/apps"');
  });
});
