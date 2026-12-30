import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AppSheet, Apps } from './Apps';

const go = () => {};

describe('the apps page as it renders', () => {
  it('lists three platforms, each with its own page', () => {
    const html = renderToStaticMarkup(<Apps navigate={go} />);
    expect((html.match(/class="apps-card"/g) || []).length).toBe(3);
    for (const id of ['ios', 'android', 'mac']) expect(html).toContain(`href="/apps/${id}"`);
    expect(html).toContain('releases/latest/download/StemVault-arm64.dmg');
  });

  it('says what changes and what does not, without promising a date', () => {
    const html = renderToStaticMarkup(<Apps navigate={go} />);
    expect(html).toContain('What stays the same');
    expect(html).toContain('native apps are in development');
    expect(html).not.toMatch(/promise we broke|in the press|ticket/i);
  });

  it('offers no store link before there is one', () => {
    const html = renderToStaticMarkup(<AppSheet id="ios" navigate={go} />);
    expect(html).not.toContain('Get it on');
    expect(html).toContain('iPhone &amp; iPad');
    expect(html).toContain('No date has been announced');
    expect(html).toContain('Good to know');
  });

  it('sends an unknown app back to the list', () => {
    const html = renderToStaticMarkup(<AppSheet id="nokia" navigate={go} />);
    expect(html).toContain('App not found');
    expect(html).toContain('href="/apps"');
  });
});
