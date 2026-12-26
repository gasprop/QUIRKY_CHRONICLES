import { useEffect, useState } from 'react';
import { APPS, APPS_PATH, appById, appPath, type AppId, type AppRelease } from '../lib/apps';
import { inApp } from '../lib/router';

/** The three marks, drawn flat in the house palette — no logos, no borrowed shapes. */
function Glyph({ id }: { id: AppId }) {
  const common = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  if (id === 'ios') {
    return <svg {...common}><rect x="6.4" y="2" width="11.2" height="20" rx="3.1" /><path d="M10.3 4.4h3.4" /></svg>;
  }
  if (id === 'android') {
    return <svg {...common}><rect x="5.6" y="2.4" width="12.8" height="19.2" rx="1.8" /><path d="M9 6.6h6M9.9 18.2h4.2" /></svg>;
  }
  return <svg {...common}><rect x="2.6" y="4.6" width="18.8" height="11.6" rx="1.6" /><path d="M1.4 19.4h21.2" /><circle cx="12" cy="10.4" r="2.7" /><path d="M12 10.4v-1" /></svg>;
}

/** The store link, once there is a store. Until then nothing here pretends to be a button. */
function StoreLink({ app }: { app: AppRelease }) {
  if (!app.url) return null;
  return (
    <a className="btn on apps-store" href={app.url} rel="noreferrer noopener">
      Get it on {app.store}
    </a>
  );
}

type Deferred = { prompt: () => Promise<void> };

/** True when the page is already running from the home screen (or during a plain render, where there is no screen). */
const installedAlready = () => {
  if (typeof matchMedia !== 'function') return false;
  if (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches) return true;
  return typeof navigator !== 'undefined' && (navigator as Navigator & { standalone?: boolean }).standalone === true;
};

/** The site installs today; the apps are the nicer version of the same thing. */
function useInstall() {
  const [offer, setOffer] = useState<Deferred | null>(null);
  const [installed, setInstalled] = useState(installedAlready);
  useEffect(() => {
    const offered = (e: Event) => { e.preventDefault(); setOffer(e as unknown as Deferred); };
    const done = () => { setInstalled(true); setOffer(null); };
    addEventListener('beforeinstallprompt', offered);
    addEventListener('appinstalled', done);
    return () => { removeEventListener('beforeinstallprompt', offered); removeEventListener('appinstalled', done); };
  }, []);
  return { offer, installed };
}

function InstallNow() {
  const { offer, installed } = useInstall();
  if (installed) {
    return (
      <p className="apps-installed">
        <b>It is already on this device.</b> Opened from the home screen, it runs without the browser around it —
        the closest thing to the app above.
      </p>
    );
  }
  return (
    <div className="apps-install">
      {offer && (
        <button className="btn on" type="button" onClick={() => void offer.prompt()}>
          Install this site
        </button>
      )}
      <details className="apps-steps" open={!offer}>
        <summary>{offer ? 'Or do it by hand' : 'How to put it on your home screen'}</summary>
        <ol>
          <li><b>iPhone &amp; iPad</b> — Safari: <i>Share</i>, then <i>Add to Home Screen</i>.</li>
          <li><b>Android</b> — Chrome: the <i>⋮</i> menu, then <i>Install app</i> (or <i>Add to Home screen</i>).</li>
          <li><b>Mac &amp; Windows</b> — Chrome or Edge: the install icon at the right of the address bar.</li>
        </ol>
        <p className="muted">Once it is installed it opens full screen, and a song you have downloaded plays with no signal at all.</p>
      </details>
    </div>
  );
}

/** The hook the page rests on: the web app is real, the three apps are the same thing in a nicer box. */
function NowSection() {
  return (
    <section className="apps-now" aria-labelledby="apps-now-title">
      <div className="apps-receipt-head">
        <h2 id="apps-now-title">You do not have to wait</h2>
        <span className="apps-receipt-date">no. 001 · the meantime</span>
      </div>
      <p>
        The website already does the thing: separate the parts, loop a bar, slow it down without the pitch moving,
        and keep a song on the device for later. Put it on your home screen and it stops looking like a website.
      </p>
      <InstallNow />
    </section>
  );
}

type Go = { navigate: (path: string) => void };

export function Apps({ navigate }: Go) {
  const live = APPS.filter((a) => a.url).length;
  return (
    <main className="page apps">
      <header className="apps-hero">
        <p className="apps-kicker">
          <span className="apps-dot" aria-hidden="true" />
          {live ? `${live} of ${APPS.length} out` : 'Pocket edition'} · in the press
        </p>
        <h1 className="apps-title">
          <span className="apps-title-print" aria-hidden="true">The vault fits in a pocket.</span>
          The vault fits in a pocket.
        </h1>
        <p className="apps-lede">
          Three apps are being printed — iPhone, Android, Mac. Same songs, same faders, same account, no second
          library to keep tidy. Each ticket below is a page of its own; the day its app is out, that ticket becomes
          the door and this page stops being a promise.
        </p>
        <p className="apps-promise"><b>No dates on this page.</b> A date we miss is a promise we broke.</p>
      </header>

      <div className="tapes apps-tape" aria-hidden="true">
        <div className="tape">
          <div style={{ animationDuration: `${APPS.length * 9}s` }}>
            {[0, 1].map((half) => (
              <p key={half}>
                {[...APPS, ...APPS].map((a, i) => (
                  <span className="apps-tape-cell" key={`${half}-${i}`}>
                    <b>{a.url ? 'Out now' : 'In the press'}</b>
                    <small>{a.name}</small>
                  </span>
                ))}
              </p>
            ))}
          </div>
        </div>
      </div>

      <ol className="apps-tickets">
        {APPS.map((app) => (
          <li key={app.id} className="apps-ticket" data-id={app.id} data-live={app.url ? '' : undefined}>
            <a href={appPath(app.id)} onClick={(e) => inApp(e, () => navigate(appPath(app.id)))}>
              <span className="apps-glyph"><Glyph id={app.id} /></span>
              <span className="apps-ticket-body">
                <strong>{app.name}</strong>
                <small>{app.system}</small>
                <em>{app.line}</em>
              </span>
              <span className="apps-stamp" aria-hidden="true">{app.url ? 'Out now' : 'In the press'}</span>
              <span className="apps-ticket-go">
                Read the ticket
                <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12h15M13 6l6 6-6 6" /></svg>
              </span>
            </a>
          </li>
        ))}
      </ol>

      <NowSection />

      <section className="apps-notes" aria-labelledby="apps-notes-title">
        <h2 id="apps-notes-title">Before anyone asks</h2>
        <dl>
          <dt>Do I have to start again?</dt>
          <dd>No. Playlists and favourites live on the server, so the apps open the account you already have.</dd>
          <dt>Will the apps have songs the website does not?</dt>
          <dd>No. There is one vault. An app is a better way to reach it, never a second, better one.</dd>
          <dt>What will they cost?</dt>
          <dd>Nothing is decided about the apps; the website stays free, with every song in it.</dd>
          <dt>Why tell us now, then?</dt>
          <dd>Because the addresses, the pages and the sitemap can all be ready before the apps are — so the day one
            ships, nothing has to be rebuilt. You are looking at exactly that.</dd>
        </dl>
      </section>

      <footer className="apps-colophon">
        <span>Set in Anton, printed on a website</span>
        <a href="/library">Back to the vault</a>
      </footer>
    </main>
  );
}

export function AppSheet({ id, navigate }: Go & { id: string }) {
  const app = appById(id);
  if (!app) {
    return (
      <main className="page apps">
        <div className="notice">
          <h2>That app is not in the press</h2>
          <p>There are three: iPhone, Android and Mac.</p>
          <a className="btn" href={APPS_PATH} onClick={(e) => inApp(e, () => navigate(APPS_PATH))}>All three</a>
        </div>
      </main>
    );
  }
  const others = APPS.filter((a) => a.id !== app.id);
  return (
    <main className="page apps app-sheet" data-id={app.id}>
      <a className="apps-back" href={APPS_PATH} onClick={(e) => inApp(e, () => navigate(APPS_PATH))}>
        <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12H5M11 6l-6 6 6 6" /></svg>
        All three
      </a>

      <header className="apps-sheet-head">
        <div className="apps-sheet-mark"><Glyph id={app.id} /></div>
        <div>
          <p className="apps-kicker">{app.url ? 'Out now' : 'In the press'}</p>
          <h1 className="apps-sheet-title">{app.name}</h1>
          <p className="apps-lede">{app.line}</p>
          <p className="apps-spec">{app.system} · {app.store}</p>
        </div>
        <span className="apps-stamp big" aria-hidden="true">{app.url ? 'Out now' : 'In the press'}</span>
      </header>

      <div className="apps-sheet-body">
        <section aria-labelledby="apps-gains">
          <h2 id="apps-gains">What a website cannot do</h2>
          <ul className="apps-list">
            {app.extras.map((line) => (
              <li key={line}>
                <svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12.5l5 5L20 6.5" /></svg>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="apps-limits">
          <h2 id="apps-limits">What it will not do</h2>
          <ul className="apps-list plain">
            {app.limits.map((line) => <li key={line}><span>{line}</span></li>)}
          </ul>
        </section>

        <section className="apps-wait" aria-labelledby="apps-wait-title">
          <h2 id="apps-wait-title">Until then</h2>
          <p>Put the site on your home screen and you are most of the way there — full screen, offline, with the
            mixer and the words.</p>
          <InstallNow />
          <p className="apps-when">
            <StoreLink app={app} />
            {!app.url && <>When it lands it will be on {app.store}, and this line becomes the link. <b>No date yet.</b></>}
          </p>
        </section>
      </div>

      <nav className="apps-others" aria-label="The other two">
        {others.map((o) => (
          <a key={o.id} href={appPath(o.id)} className="apps-other" onClick={(e) => inApp(e, () => navigate(appPath(o.id)))}>
            <span className="apps-glyph small"><Glyph id={o.id} /></span>
            <span><strong>{o.name}</strong><small>{o.line}</small></span>
          </a>
        ))}
      </nav>
    </main>
  );
}
