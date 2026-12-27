import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { FAQ, FAQ_ITEMS, FAQ_PATH, HELP, HELP_PATH, moreHref, type Block } from '../lib/help';
import { inApp } from '../lib/router';

type Go = (path: string) => void;

const still = (motion: boolean) => (motion ? 'auto' : 'smooth') as ScrollBehavior;

/**
 * Scrolls to a section once it is on the page. A section that lives on the other page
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

/** A section already named in the address bar: a shared link, or a back button. */
function useLandOnHash() {
  useEffect(() => {
    const id = location.hash.slice(1);
    if (id) landOn(id);
  }, []);
}

/** Which section the reader is in, so the contents rail can say so. */
function useReading(ids: string[]) {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    const look = () => {
      const line = window.innerHeight * 0.22;
      let found: string | null = null;
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) found = id;
      }
      setCurrent(found);
    };
    look();
    addEventListener('scroll', look, { passive: true });
    addEventListener('resize', look);
    return () => { removeEventListener('scroll', look); removeEventListener('resize', look); };
  }, [ids]);
  return current;
}

/** On a phone the rail is one long row: keep the current chip in sight. */
function useRailFollow(active: string | null) {
  useEffect(() => {
    const rail = document.querySelector<HTMLElement>('.help-contents ol');
    if (!rail || rail.scrollWidth <= rail.clientWidth + 4) return;
    const chip = rail.querySelector<HTMLElement>('a[aria-current="true"]');
    if (!chip) return;
    const want = chip.offsetLeft - (rail.clientWidth - chip.offsetWidth) / 2;
    rail.scrollTo({ left: Math.max(0, want), behavior: 'smooth' });
  }, [active]);
}

/**
 * A link that keeps the page in the app when it can. A bare #section is left to the
 * browser: the router only knows page addresses, and a fragment is not one.
 */
function GoLink({ href, children, navigate }: { href: string; children: ReactNode; navigate: Go }) {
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
  const ids = useMemo(() => HELP.sections.map((s) => s.id), []);
  const reading = useReading(ids);
  useRailFollow(reading);

  return (
    <main className="page help" id="top">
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
              <li key={s.id}>
                <a href={`#${s.id}`} aria-current={reading === s.id ? 'true' : undefined}>{s.title}</a>
              </li>
            ))}
          </ol>
          <p className="help-contents-foot"><GoLink href={FAQ_PATH} navigate={navigate}>The short answers</GoLink></p>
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

          <p className="help-top"><a href="#top">Back to the top</a></p>
        </div>
      </div>
    </main>
  );
}

const words = (item: { q: string; a: string }) => `${item.q} ${item.a}`.toLowerCase();

export function FaqPage({ navigate }: { navigate: Go }) {
  useLandOnHash();
  const ids = useMemo(() => FAQ.groups.map((g) => g.id), []);
  const reading = useReading(ids);
  useRailFollow(reading);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const needle = query.trim().toLowerCase();
  const groups = FAQ.groups.map((g) => ({
    ...g,
    items: needle ? g.items.filter((i) => words(i).includes(needle)) : g.items,
  }));
  const found = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <main className="page faq" id="top">
      <div className="page-head">
        <h1>{FAQ.title}</h1>
        <GoLink href={HELP_PATH} navigate={navigate}>Help</GoLink>
      </div>
      <header className="help-intro">
        <p className="help-lede">{FAQ.heading}</p>
        <p>{FAQ.intro} There are {FAQ_ITEMS.length} of them.</p>
      </header>

      <div className="help-body">
        <nav className="help-contents" aria-label="On this page">
          <h2>On this page</h2>
          <ol>
            {groups.filter((g) => g.items.length).map((g) => (
              <li key={g.id}>
                <a href={`#${g.id}`} aria-current={reading === g.id ? 'true' : undefined}>{g.title}</a>
              </li>
            ))}
          </ol>
          <p className="help-contents-foot"><GoLink href={HELP_PATH} navigate={navigate}>The full help page</GoLink></p>
        </nav>

        <div className="faq-body">
          <div className="faq-find">
            <label>
              <span className="sr">Search the questions</span>
              <input
                type="search"
                placeholder="Search the questions"
                value={query}
                onChange={(e) => { setQuery(e.target.value); setOpen(null); }}
              />
            </label>
            <p className="muted small" role="status">
              {needle ? `${found} ${found === 1 ? 'question' : 'questions'} mention that.` : `All ${FAQ_ITEMS.length} questions.`}
            </p>
          </div>

          {!found && (
            <p className="faq-empty">
              Nothing here matches “{query.trim()}”. Try a shorter word, or read the <GoLink href={HELP_PATH} navigate={navigate}>help page</GoLink>.
            </p>
          )}

          {groups.filter((g) => g.items.length).map((g) => (
            <section key={g.id} id={g.id} aria-labelledby={`${g.id}-title`}>
              <h2 id={`${g.id}-title`}>{g.title}</h2>
              <div className="qa-list">
                {g.items.map((item) => {
                  const key = item.q;
                  const isOpen = open === key;
                  return (
                    <details
                      key={key}
                      className="qa"
                      open={isOpen}
                      onClick={(e) => {
                        // one at a time: opening a second question closes the first
                        const summary = (e.target as HTMLElement).closest('summary');
                        if (!summary) return;
                        e.preventDefault();
                        setOpen(isOpen ? null : key);
                      }}
                    >
                      <summary>
                        <span className="qa-q">{item.q}</span>
                        <span className="qa-mark" aria-hidden="true" />
                      </summary>
                      <div className="qa-a">
                        <p>{item.a}</p>
                        <GoLink href={moreHref(item.more)} navigate={navigate}>Read the long version</GoLink>
                      </div>
                    </details>
                  );
                })}
              </div>
            </section>
          ))}

          <section className="help-stuck" aria-labelledby="faq-stuck">
            <h2 id="faq-stuck">Not here?</h2>
            <p>
              The help page covers all of it with a bit more room. If something is still wrong, write to me.
              My account is pinned first on the People page.
            </p>
            <p className="help-links">
              <GoLink href={HELP_PATH} navigate={navigate}>Help</GoLink>
              <span aria-hidden="true"> · </span>
              <GoLink href="/discover/users" navigate={navigate}>People</GoLink>
            </p>
          </section>

          <p className="help-top"><a href="#top">Back to the top</a></p>
        </div>
      </div>
    </main>
  );
}
