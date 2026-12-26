/**
 * The three apps, read from `apps.json` at the repository root.
 *
 * That file is the single source: this module, `scripts/prerender.mjs` and
 * `scripts/sitemap.mjs` all read it, so a release is one edit — put a store URL in
 * `url` and the card on /apps links to the store, the detail page gains the link and the
 * prerendered page starts advertising the download. While `url` is null the pages say the
 * app is in development and show no store badge at all.
 */
import raw from '../../apps.json';

export type AppId = 'ios' | 'android' | 'mac';

export interface AppRelease {
  id: AppId;
  /** The device, as the store names it. */
  name: string;
  /** What it needs to run. */
  system: string;
  /** Where it will live — "the App Store", "Google Play". */
  store: string;
  /** Null while the app is in development. */
  url: string | null;
  line: string;
  extras: string[];
  notes: string[];
}

export const APPS = raw.apps as unknown as AppRelease[];

export const appById = (id: string): AppRelease | null => APPS.find((a) => a.id === id) ?? null;

export const appPath = (id: AppId | string) => `/apps/${id}`;

/** True once at least one app has a store link. */
export const anyLive = () => APPS.some((a) => !!a.url);

export const APPS_PATH = '/apps';
