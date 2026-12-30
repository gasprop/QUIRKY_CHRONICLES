import { useEffect, useState } from 'react';
import { APPS, APPS_PATH, appById, appPath, type AppId, type AppRelease } from '../lib/apps';
import { inApp } from '../lib/router';

/** Platform marks, drawn in the site's line style: a phone, the Android figure, a laptop. */
function PlatformIcon({ id }: { id: AppId }) {
  const shared = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  if (id === 'ios') {
    return (
      <svg {...shared}>
        <rect x="5.8" y="1.8" width="12.4" height="20.4" rx="3.4" />
        <path d="M10.4 4.5h3.2" />
        <path d="M9.4 19.4h5.2" strokeWidth="2.2" />
      </svg>
    );
  }
  if (id === 'android') {
    // the head: a dome, two antennae, two eyes — the shape people recognise
    return (
      <svg {...shared}>
        <path d="M4 17.2a8 8 0 0116 0z" />
        <path d="M2.4 17.2h19.2" strokeWidth="1.8" />
        <path d="M7.9 10.3L6.3 7.2M16.1 10.3l1.6-3.1" />
        <circle cx="9.2" cy="13.9" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="14.8" cy="13.9" r="1.2" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg {...shared}>
      <rect x="3.4" y="3.8" width="17.2" height="10.6" rx="1.5" />
      <path d="M3.4 14.4h17.2l1.9 3.4H1.5z" />
      <path d="M10.3 16.2h3.4" />
    </svg>
  );
}

type Deferred = { prompt: () => Promise<void> };

const installedAlready = () => {
  if (typeof matchMedia !== 'function') return false;
  if (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches) return true;
  return typeof navigator !== 'undefined' && (navigator as Navigator & { standalone?: boolean }).standalone === true;
};

/** The website installs today; the apps are the native version of the same thing. */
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
    return <p className="apps-installed">You are using the installed version of the site. It opens full screen and plays downloaded songs offline.</p>;
  }
  return (
    <div className="apps-install">
      {offer && <button className="btn on" type="button" onClick={() => void offer.prompt()}>Install this site</button>}
      <details className="apps-steps" open={!offer}>
        <summary>{offer ? 'Install instructions' : 'How to install it'}</summary>
        <ol>
          <li><b>iPhone &amp; iPad</b> — in Safari, choose <i>Share</i>, then <i>Add to Home Screen</i>.</li>
          <li><b>Android</b> — in Chrome, open the <i>⋮</i> menu, then <i>Install app</i>.</li>
          <li><b>Mac &amp; Windows</b> — in Chrome or Edge, use the install icon in the address bar.</li>
        </ol>
        <p className="muted">Installed, it opens without browser controls and keeps downloaded songs available offline.</p>
      </details>
    </div>
  );
}

function StoreLink({ app }: { app: AppRelease }) {
  if (!app.url) return null;
  return <a className="btn on apps-store" href={app.url} rel="noreferrer noopener">{app.id==='mac'?'Download for Mac · DMG':'Get it on '+app.store}</a>;
}

export function Apps({ navigate }: { navigate: (path: string) => void }) {
  return (
    <main className="page apps">
      <header className="apps-head">
        <p className="apps-eyebrow">Apps</p>
        <h1>Stem Vault for iPhone, Android and Mac</h1>
        <p>
          Stem Vault is available for Apple silicon Macs. On iPhone and Android, install the web player from your browser while the native apps are in development.
        </p>
        {APPS.filter(app=>app.url).map(app=><StoreLink key={app.id} app={app}/>)}
      </header>

      <ul className="apps-grid">
        {APPS.map((app) => (
          <li key={app.id} className="apps-card" data-id={app.id}>
            <a href={appPath(app.id)} onClick={(e) => inApp(e, () => navigate(appPath(app.id)))}>
              <span className="apps-icon"><PlatformIcon id={app.id} /></span>
              <h2>{app.name}</h2>
              <p className="apps-system">{app.system}</p>
              <p className="apps-line">{app.line}</p>
              <ul className="apps-features">
                {app.extras.map((feature) => <li key={feature}>{feature}</li>)}
              </ul>
              <span className="apps-more">
                Details
                <svg viewBox="0 0 24 24" aria-hidden="true" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12h15M13 6l6 6-6 6" /></svg>
              </span>
            </a>
          </li>
        ))}
      </ul>

      <section className="apps-section" aria-labelledby="apps-today">
        <h2 id="apps-today">Use the website on your phone now</h2>
        <div className="apps-panel">
          <p>The site installs to your home screen and plays downloaded songs offline. No store and no waiting.</p>
          <InstallNow />
        </div>
      </section>

      <section className="apps-section" aria-labelledby="apps-same">
        <h2 id="apps-same">What stays the same</h2>
        <ul className="apps-facts">
          <li><b>Your account</b><span>Playlists, favourites and listening history are stored on the server. Sign in once.</span></li>
          <li><b>The library</b><span>Every song in the vault, including songs added after an app is released.</span></li>
          <li><b>No exclusive tracks</b><span>The apps are another way to use the site, not a second catalogue.</span></li>
          <li><b>Price</b><span>The website stays free. Pricing for the apps is not decided.</span></li>
        </ul>
      </section>
    </main>
  );
}

export function AppSheet({ id, navigate }: { id: string; navigate: (path: string) => void }) {
  const app = appById(id);
  if (!app) {
    return (
      <main className="page apps">
        <div className="notice">
          <h2>App not found</h2>
          <p>The apps are available for iPhone, Android and Mac.</p>
          <a className="btn" href={APPS_PATH} onClick={(e) => inApp(e, () => navigate(APPS_PATH))}>All apps</a>
        </div>
      </main>
    );
  }
  const others = APPS.filter((a) => a.id !== app.id);
  return (
    <main className="page apps app-sheet" data-id={app.id}>
      <a className="apps-back" href={APPS_PATH} onClick={(e) => inApp(e, () => navigate(APPS_PATH))}>
        <svg viewBox="0 0 24 24" aria-hidden="true" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12H5M11 6l-6 6 6 6" /></svg>
        All apps
      </a>

      <header className="apps-sheet-head">
        <span className="apps-icon"><PlatformIcon id={app.id} /></span>
        <div>
          <h1 className="apps-sheet-title">{app.name}</h1>
          <p className="apps-meta">{app.system} · {app.url ? `Available on ${app.store}` : `Coming soon to ${app.store}`}</p>
          <p className="apps-line">{app.line}</p>
          <StoreLink app={app}/>
        </div>
      </header>

      <section className="apps-section" aria-labelledby="apps-adds">
        <h2 id="apps-adds">What the app adds</h2>
        <ul className="apps-checks">
          {app.extras.map((feature) => (
            <li key={feature}>
              <svg viewBox="0 0 24 24" aria-hidden="true" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12.5l5 5L20 6.5" /></svg>
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="apps-section" aria-labelledby="apps-know">
        <h2 id="apps-know">Good to know</h2>
        <ul className="apps-notes">
          {app.notes.map((note) => <li key={note}>{note}</li>)}
        </ul>
      </section>

      <section className="apps-section" aria-labelledby="apps-meanwhile">
        <h2 id="apps-meanwhile">{app.url?'Install Stem Vault':'Until it is released'}</h2>
        <div className="apps-panel">
          <p>The website runs on the same system today, including downloads for offline listening.</p>
          <InstallNow />
          <p className="apps-when">

            {!app.url && <>When released it will be available on {app.store}. No date has been announced.</>}
          </p>
        </div>
      </section>

      <nav className="apps-others" aria-label="Other platforms">
        {others.map((o) => (
          <a key={o.id} href={appPath(o.id)} className="apps-other" onClick={(e) => inApp(e, () => navigate(appPath(o.id)))}>
            <span className="apps-icon"><PlatformIcon id={o.id} /></span>
            <span><strong>{o.name}</strong><small>{o.line}</small></span>
          </a>
        ))}
      </nav>
    </main>
  );
}
