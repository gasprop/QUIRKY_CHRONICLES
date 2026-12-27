import type { ReactNode } from 'react';
import { IDENTITY } from '../lib/identity';
import { FAQ_PATH, HELP_PATH } from '../lib/help';
import { inApp } from '../lib/router';

type Go = (path: string) => void;

function Link({ href, children, navigate }: { href: string; children: ReactNode; navigate: Go }) {
  return <a href={href} onClick={(e) => inApp(e, () => navigate(href))}>{children}</a>;
}

/**
 * The page that answers the question a search engine, and a curious person, both ask first:
 * who is behind this. One name, spelled once, in a place that can be quoted.
 */
export function AboutPage({ navigate }: { navigate: Go }) {
  const facts: [string, ReactNode][] = [
    ['Founder and owner', IDENTITY.name],
    ['Running since', IDENTITY.foundingDate],
    ['Where', IDENTITY.location],
  ];
  return (
    <main className="page about-page">
      <div className="page-head">
        <h1>About</h1>
        <Link href={HELP_PATH} navigate={navigate}>Help</Link>
      </div>

      <header className="about-page-intro">
        <p className="about-page-lede">
          Stem Vault is built and run by {IDENTITY.name}, who also wrote the help pages and answers the mail.
        </p>
        <p>
          There is no company behind it, no team and no plan to sell it. One person, one catalogue of
          songs pulled apart into their pieces, and a player that lets you hear each piece on its own.
        </p>
      </header>

      <dl className="about-page-facts">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        <div>
          <dt>Write to</dt>
          <dd>
            {IDENTITY.emails.map((mail, i) => (
              <span key={mail}>
                {i > 0 && <span aria-hidden="true"> · </span>}
                <a href={`mailto:${mail}`}>{mail}</a>
              </span>
            ))}
          </dd>
        </div>
        <div>
          <dt>The catalogue</dt>
          <dd>Hugging Face, so a new song appears without a redeploy</dd>
        </div>
      </dl>

      <div className="about-page-body">
        <h2>Why it exists</h2>
        <p>
          I learn songs by taking them apart. A recording is usually a mix of five or six parts, and the
          part I cannot hear is the part I cannot play. Stem Vault started as a way to fix that for myself:
          give every part its own fader, put the words on the screen, and let me slow the whole thing down
          without the voice turning into a growl.
        </p>
        <p>
          The first version went up in {IDENTITY.foundingDate}, and the idea has not moved since. A song
          arrives in the pieces it was mixed from. You drop the ones you do not want, loop four bars until
          they stop fighting you, and the words follow along.
        </p>

        <h2>How it is put together</h2>
        <p>
          The site is a browser app. The songs and their files live in a catalogue on Hugging Face, which is
          why an upload shows up here without anyone rebuilding the site. The server has one job: it remembers
          your account, your favourites, your playlists and who follows you. Everything else, the mixing, the
          slowing, the looping and the lyrics, happens on your own device.
        </p>
        <p>
          The help page is written by the same person who writes the code, which is why it explains what the
          buttons actually do rather than what a marketing team hoped they did.
        </p>

        <h2>What I do not do</h2>
        <ul>
          <li>No advertising, and nothing here is sold.</li>
          <li>No recommendation engine deciding what you should hear next.</li>
          <li>No account needed to listen, mix or practise.</li>
          <li>No selling of the catalogue, and no watermark on the songs.</li>
        </ul>

        <h2>What I look after</h2>
        <p>
          The player, the catalogue, the words on the help page, the accounts and the mail. When something is
          broken, it is usually me who fixes it, which is a good reason to tell me plainly what happened and
          what you were doing at the time.
        </p>

        <h2>Write to me</h2>
        <p>
          {IDENTITY.emails.map((mail, i) => (
            <span key={mail}>
              {i > 0 && <span aria-hidden="true"> · </span>}
              <a href={`mailto:${mail}`}>{mail}</a>
            </span>
          ))}
          . Both reach me. If a song is the problem, send its address so I can open the same one.
        </p>
        <p className="about-page-links">
          <Link href={HELP_PATH} navigate={navigate}>Help</Link>
          <span aria-hidden="true"> · </span>
          <Link href={FAQ_PATH} navigate={navigate}>FAQ</Link>
          <span aria-hidden="true"> · </span>
          <Link href="/discover/users" navigate={navigate}>People</Link>
        </p>
      </div>
    </main>
  );
}
