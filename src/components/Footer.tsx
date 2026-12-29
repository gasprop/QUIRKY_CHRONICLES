import { inApp } from '../lib/router';

const LINKS: { label: string; href: string }[] = [
  { label: 'About', href: '/about' },
  { label: 'Help', href: '/help' },
  { label: 'FAQ', href: '/faq' },
  { label: 'Artists', href: '/discover/artists' },
  { label: 'Artwork', href: '/art' },
  { label: 'Top songs', href: '/discover/songs' },
  { label: 'People', href: '/discover/users' },
  { label: 'Apps', href: '/apps' },
];

/** The quiet foot of every page: the addresses a reader looks for at the bottom. */
export function Footer({ navigate }: { navigate: (path: string) => void }) {
  return (
    <footer className="site-foot">
      <nav aria-label="About this site">
        {LINKS.map((l) => (
          <a key={l.href} href={l.href} onClick={(e) => inApp(e, () => navigate(l.href))}>{l.label}</a>
        ))}
      </nav>
      <p>Stem Vault (stemv.in): vocals, drums, bass and the rest, each on its own fader. Made by Aryan.</p>
    </footer>
  );
}
