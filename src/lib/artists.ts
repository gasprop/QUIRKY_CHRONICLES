/**
 * The singer portraits in public/artists — one purpose-made flat portrait each.
 * Anything not in this list still gets a face: initials on a disc, so a new
 * artist in the catalog never shows a broken image.
 */
export const ARTIST_ART = [
  'arijit-singh', 'mohit-chauhan', 'sonu-nigam', 'atif-aslam', 'pritam',
  'alisha-chinai', 'caralisa-monteiro', 'krishnakali-saha', 'vishal-shekhar', 'sachin-jigar',
  'amit-trivedi', 'shreya-ghoshal', 'kk', 'jubin-nautiyal', 'mustafa-zahid',
  'gajendra-verma', 'mohammed-irfan', 'akhil-sachdeva', 'zak-azoury', 'tame-impala',
  'palak-muchhal', 'mithoon', 'jeet-gannguli', 'shashwat-sachdev', 'kushagra',
  'arpit-bala', 'abeer-arora', 'navjot-ahuja', 'jalraj', 'jvstsayin',
  'saaheal', 'saim-bhat', 'afusic',
  'banjaare', 'armaan-khan',
  // The catalogue's one-song credits: singers who topped out at a single track and used to sit
  // in the grid as two letters. Drawn in the same hand as the rest, so no face is a blank tile.
  'ed-sheeran', 'sia', 'charlie-puth', 'katy-perry', 'laufey',
  'nusrat-fateh-ali-khan', 'udit-narayan', 'kavita-krishnamurthy',
  'shekhar-ravjiani', 'salim-merchant',
  'roopkumar-rathod', 'sona-mohapatra', 'javed-bashir', 'salman-khan', 'meet-bros',
  'dominic-fike', 'radwimps', 'altamash-faridi', 'jyotica-tangri', 'abdul-hannan',
  'adil', 'alisoomromusic', 'ashish-bhatia', 'bharath', 'khan', 'lashari', 'madhurxo',
  'noor', 'omkar-singh', 'praagya',
  'rovalio', 'shanzy-sial', 'sumedha-karmahe', 'toaka', 'toorjo-dey', 'sufr',
  // Singers the catalogue has no song by yet: the artwork is on disk and the slug is what
  // `artistSlug()` will make of their name, so the first song that credits them shows a face
  // without anyone touching this file again.
  'a-r-rahman', 'sunidhi-chauhan', 'neha-kakkar', 'darshan-raval', 'diljit-dosanjh',
  'karan-aujla', 'divine', 'anuv-jain', 'prateek-kuhad', 'b-praak',
  'shankar-mahadevan', 'kailash-kher', 'papon', 'sukhwinder-singh', 'mika-singh',
  'tulsi-kumar', 'neeti-mohan', 'jonita-gandhi',
  'anirudh-ravichander', 'armaan-malik', 'vishal-mishra', 'jasleen-royal',
  'guru-randhawa', 'yo-yo-honey-singh', 'ap-dhillon',
  'sid-sriram', 'javed-ali', 'sachet-tandon', 'santhosh-narayanan',
] as const;

/**
 * The catalog credits several people per song, so "Arijit Singh, Alisha Chinai,
 * Pritam" has to count for each of them. Hyphenated duos (Vishal-Shekhar,
 * Sachin-Jigar) are one act and stay whole.
 */
export function creditNames(credit: string): string[] {
  const parts = credit.split(/\s*(?:,|&|\bfeat\.?|\bft\.?|\bwith\b|\band\b)\s*/i);
  return [...new Set(parts.map((p) => p.trim()).filter(Boolean))];
}

export function artistSlug(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * One person credited under more than one name: the credit slug resolves to the
 * portrait that is actually on disk. A slug that is not here and not in
 * `ARTIST_ART` falls back to initials, never to a URL for a file that is missing.
 */
const ARTIST_ART_ALIAS: Record<string, string> = {
  'honey-singh': 'yo-yo-honey-singh',
};

/** Bump when the portraits are replaced — images are cached as immutable for a year. */
const ARTIST_ART_VERSION = 15;

export function artistArtUrl(name: string): string | null {
  const slug = artistSlug(name);
  const art = ARTIST_ART_ALIAS[slug] ?? slug;
  return (ARTIST_ART as readonly string[]).includes(art) ? `/artists/${art}.jpg?v=${ARTIST_ART_VERSION}` : null;
}

/** First letters of each word — "Vishal-Shekhar" gives VS, "Pritam" gives P. */
export function artistInitials(name: string): string {
  const parts = name.split(/[\s-]+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((p) => p[0] ?? '');
  return (letters.join('') || name.slice(0, 1)).toUpperCase();
}
