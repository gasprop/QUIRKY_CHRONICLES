// The same public source feeds the player, prerendered pages and sitemap.
// Never expose credentials or query parameters in the client bundle.
const fallback = 'https://huggingface.co/datasets/aryanhubhaimai/music-stem-vault/resolve/main/';
function publicSource() {
  const value = process.env.MUSIC_BASE_URL?.trim();
  if (!value) return fallback;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.search || url.hash || url.username || url.password) {
    throw Error('MUSIC_BASE_URL must be a public HTTPS directory without credentials, query or fragment');
  }
  return url.href.replace(/(?:\/catalog\.json|\/+)?$/, '/');
}
export const musicBase = publicSource();
export const catalogUrl = process.env.CATALOG_URL || musicBase + 'catalog.json';
