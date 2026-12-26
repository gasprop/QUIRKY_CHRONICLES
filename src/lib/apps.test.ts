import { describe, expect, it } from 'vitest';
import { APPS, anyLive, appById, appPath } from './apps';
import { parseRoute } from './router';
import { seoFor } from './seo';

describe('the apps page', () => {
  it('gives every app an address of its own, and keeps the rest outside', () => {
    expect(parseRoute('/apps')).toEqual({ page: 'apps' });
    expect(APPS.map((a) => parseRoute(appPath(a.id)))).toEqual(APPS.map((a) => ({ page: 'app', id: a.id })));
    expect(parseRoute('/apps/windows')).toEqual({ page: 'notfound' });
    expect(appById('nokia')).toBeNull();
  });

  it('describes every app well enough to print a ticket', () => {
    expect(APPS.length).toBe(3);
    expect(new Set(APPS.map((a) => a.id)).size).toBe(APPS.length);
    for (const app of APPS) {
      expect(app.name.length, app.id).toBeGreaterThan(2);
      expect(app.system, app.id).toMatch(/or later/);
      expect(app.extras.length, app.id).toBeGreaterThanOrEqual(3);
      expect(app.limits.length, app.id).toBeGreaterThanOrEqual(1);
      expect(app.url === null || /^https:\/\//.test(app.url), app.id).toBe(true);
    }
  });

  it('is a page of its own in the head, hub and ticket alike', () => {
    const hub = seoFor({ page: 'apps' }, []);
    expect(hub.path).toBe('/apps');
    expect(hub.robots).toContain('index');
    for (const app of APPS) {
      const sheet = seoFor({ page: 'app', id: app.id }, []);
      expect(sheet.path, app.id).toBe(appPath(app.id));
      expect(sheet.title, app.id).toContain(app.name);
      expect(sheet.robots, app.id).toContain('index');
    }
  });

  it('never advertises a download before there is one', () => {
    expect(anyLive()).toBe(APPS.some((a) => a.url));
    for (const app of APPS.filter((a) => !a.url)) {
      expect(seoFor({ page: 'app', id: app.id }, []).description, app.id).not.toContain('Out now');
    }
  });
});
