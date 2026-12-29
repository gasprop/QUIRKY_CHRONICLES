import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AboutPage } from './About';
import { IDENTITY } from '../lib/identity';

const go = () => {};

describe('the about page as it renders', () => {
  const html = renderToStaticMarkup(<AboutPage navigate={go} />);

  it('has one heading and puts a name in the first sentence', () => {
    expect((html.match(/<h1/g) || []).length).toBe(1);
    expect(html).toMatch(/Stem Vault is built and run by Aryan/);
    expect(html).toContain('Founder and owner');
  });

  it('offers both addresses as real mail links', () => {
    for (const mail of IDENTITY.emails) expect(html).toContain(`href="mailto:${mail}"`);
  });

  it('keeps the reading links on the page', () => {
    for (const href of ['/help', '/faq', '/discover/users']) expect(html).toContain(`href="${href}"`);
  });

  it('says what it does not do, without an em dash', () => {
    expect(html).toMatch(/No advertising, and nothing here is sold\./);
    expect(html).not.toMatch(/[\u2014\u2013]/);
  });
});
