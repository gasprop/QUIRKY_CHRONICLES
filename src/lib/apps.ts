/**
 * The three apps, read from `apps.json` at the repository root.
 *
 * That file is the single source: this module, `scripts/prerender.mjs` and
 * `scripts/sitemap.mjs` all read it, so a release is one edit — put a store URL in
 * `url` and the ticket on /apps becomes a real button, the sheet gains a link and the
 * page keeps its address. While `url` is null the page promises nothing it cannot keep.
 */
import raw from '../../apps.json';

export type AppId = 'ios' | 'android' | 'mac';

export interface AppRelease {
  id: AppId;
  /** The device, in the site's own words. */
  name: string;
  /** What it needs to run. */
  system: string;
  /** Where it will live — "the App Store", "Google Play". */
  store: string;
  /** Null while it is still in the press. */
  url: string | null;
  line: string;
  extras: string[];
  limits: string[];
}

export const APPS = raw.apps as unknown as AppRelease[];

export const appById = (id: string): AppRelease | null => APPS.find((a) => a.id === id) ?? null;

export const appPath = (id: AppId | string) => `/apps/${id}`;

/** The day one of them is out, this stops being a coming-soon page. */
export const anyLive = () => APPS.some((a) => !!a.url);

export const APPS_PATH = '/apps';
