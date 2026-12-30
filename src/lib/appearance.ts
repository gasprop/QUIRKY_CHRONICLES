import { readPref, writePref } from './prefs';

export type Appearance = 'system' | 'light' | 'dark';
export function appearance(): Appearance {
  const value = readPref<string>('appearance','system');
  return value === 'light' || value === 'dark' ? value : 'system';
}
function apply() {
  const mode = appearance();
  const dark = mode === 'dark' || (mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#141918' : '#f3efe4');
  window.dispatchEvent(new Event('appearancechange'));
}
export function selectAppearance(mode: Appearance) {
  writePref('appearance', mode);
  apply();
}
export function installAppearance() {
  apply();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',apply);
  window.addEventListener('storage',e=>{if(e.key==='sv:appearance')apply()});
}
