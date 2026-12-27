import { useEffect } from 'react';
import { FAQ, FAQ_ITEMS, FAQ_PATH, HELP, HELP_PATH, moreHref, type Block } from '../lib/help';
import { inApp } from '../lib/router';

type Go = (path: string) => void;

const still = (motion: boolean) => (motion ? 'auto' : 'smooth') as ScrollBehavior;

/**
 * Scrolls to a section once it is on the page. A section that lives on the *other* page
 * does not exist yet when the link is pressed, so this waits for it instead of guessing.
 */
function landOn(id: string) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let tries = 0;
  const step = () => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ block: 'start', behavior: still(reduce) });
    else if (tries++ < 30) setTimeout(step, 50);
  };
  step();
}

/** A section already linked to in the address bar — a shared link, or a back button. */
function useLandOnHash() {
  useEffect(() => {
    const id = location.hash.slice(1);
    if (id) landOn(id);
  }, []);
}

/**
 * A link that keeps the page in the app when it can. A bare `#section` is left to the
 * browser: the router only knows page addresses, and a fragment is not one.
 */
function GoLink({ href, children, navigate }: { href: string; children: React.ReactNode; navigate: Go }) {
  if (href.startsWith('#')) return <a href={href}>{children}</a>;
  const [path, hash] = href.split('#');
  return (
    <a
      href={href}
      onClick={(e) => inApp(e, () => {
        navigate(path);
        if (!hash) return;
        landOn(hash);
        // keep the address shareable without spending a second history entry on it
        history.replaceState(history.state, '', `${path}#${hash}`);
      })}
    >{children}</a>
  );
}

function Blocks({ blocks, navigate }: { blocks: Block[]; navigate: Go }) {
  return (
    <>
      {blocks.map((b, i) => {
        if ('p' in b) return <p key={i}>{b.p}</p>;
        if ('h3' in b) return <h3 key={i}>{b.h3}</h3>;
        if ('ul' in b) return <ul key={i}>{b.ul.map((li) => <li key={li}>{li}</li>)}</ul>;
        if ('ol' in b) return <ol key={i}>{b.ol.map((li) => <li key={li}>{li}</li>)}</ol>;
        if ('note' in b) return <p key={i} className="help-note">{b.note}</p>;
        if ('links' in b) {
          return (
            <p key={i} className="help-links">
              {b.links.map((l, n) => (
                <span key={l.href}>
                  {n > 0 && <span aria-hidden="true"> · </span>}
                  <GoLink href={l.href} navigate={navigate}>{l.label}</GoLink>
                </span>
              ))}
            </p>
          );
        }
        return (
          <div key={i} className="help-table-wrap">
            <table className="help-table">
              <thead><tr>{b.table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
              <tbody>
                {b.table.rows.map((row) => (
                  <tr key={row[0]}>
                    {row.map((cell, c) => (c === 0 ? <td key={c}><kbd>{cell}</kbd></td> : <td key={c}>{cell}</td>))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </>
  );
}

export function HelpPage({ navigate }: { navigate: Go }) {
  useLandOnHash();
  return (
    <main className="page help">
      <div className="page-head">
        <h1>{HELP.title}</h1>
        <GoLink href={FAQ_PATH} navigate={navigate}>FAQ</GoLink>
      </div>
      <header className="help-intro">
        <p className="help-lede">{HELP.heading}</p>
        {HELP.intro.map((p) => <p key={p}>{p}</p>)}
      </header>

      <div className="help-body">
        <nav className="help-contents" aria-label="On this page">
          <h2>On this page</h2>
          <ol>
            {HELP.sections.map((s) => (
              <li key={s.id}><a href={`#${s.id}`}>{s.title}</a></li>
            ))}
          </ol>
          <p className="help-contents-foot"><GoLink href={FAQ_PATH} navigate={navigate}>Questions, answered</GoLink></p>
        </nav>

        <div className="help-sections">
          {HELP.sections.map((s) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`}>
              <h2 id={`${s.id}-title`}>{s.title}</h2>
              <Blocks blocks={s.blocks} navigate={navigate} />
            </section>
          ))}

          <section className="help-stuck" aria-labelledby="stuck">
            <h2 id="stuck">{HELP.end.title}</h2>
            <p>{HELP.end.p}</p>
            <p className="help-links">
              <GoLink href="/discover/users" navigate={navigate}>People</GoLink>
              <span aria-hidden="true"> · </span>
              <GoLink href={FAQ_PATH} navigate={navigate}>FAQ</GoLink>
              <span aria-hidden="true"> · </span>
              <GoLink href="/library" navigate={navigate}>Library</GoLink>
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}

export function FaqPage({ navigate }: { navigate: Go }) {
  useLandOnHash();
  const count = FAQ_ITEMS.length;
  return (
    <main className="page faq">
      <div className="page-head">
        <h1>{FAQ.title}</h1>
        <GoLink href={HELP_PATH} navigate={navigate}>Help</GoLink>
      </div>
      <header className="help-intro">
        <p className="help-lede">{FAQ.heading}</p>
        <p>{FAQ.intro} {count} of them, grouped by what they are about.</p>
      </header>

      <div className="help-body">
        <nav className="help-contents" aria-label="On this page">
          <h2>On this page</h2>
          <ol>
            {FAQ.groups.map((g) => (
              <li key={g.id}><a href={`#${g.id}`}>{g.title}</a></li>
            ))}
          </ol>
          <p className="help-contents-foot"><GoLink href={HELP_PATH} navigate={navigate}>The full help page</GoLink></p>
        </nav>

        <div className="faq-body">
        {FAQ.groups.map((g) => (
          <section key={g.id} id={g.id} aria-labelledby={`${g.id}-title`}>
            <h2 id={`${g.id}-title`}>{g.title}</h2>
            <div className="qa-list">
              {g.items.map((item) => (
                <details key={item.q} className="qa">
                  <summary>
                    <span className="qa-q">{item.q}</span>
                    <span className="qa-mark" aria-hidden="true" />
                  </summary>
                  <div className="qa-a">
                    <p>{item.a}</p>
                    <GoLink href={moreHref(item.more)} navigate={navigate}>Read the long version</GoLink>
                  </div>
                </details>
              ))}
            </div>
          </section>
        ))}
        <section className="help-stuck" aria-labelledby="faq-stuck">
          <h2 id="faq-stuck">Not here?</h2>
          <p>
            The help page covers all of it in more detail. If something is still wrong, write to the account that
            runs the vault — it is pinned first on the People page.
          </p>
          <p className="help-links">
            <GoLink href={HELP_PATH} navigate={navigate}>Help</GoLink>
            <span aria-hidden="true"> · </span>
            <GoLink href="/discover/users" navigate={navigate}>People</GoLink>
          </p>
        </section>
        </div>
      </div>
    </main>
  );
}
