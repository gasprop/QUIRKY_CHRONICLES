/**
 * 404, in the app: the same huge number as the standalone page, but with live links so a
 * wrong turn inside the app never dead-ends. The middle zero is a record that keeps
 * spinning (unless the reader has asked for less motion).
 */
export function Lost({ note, navigate }: { note?: string; navigate: (to: string) => void }) {
  return (
    <main className="lost">
      <h1 className="sr">Page not found</h1>
      <div className="lost-big" aria-hidden="true">
        <span className="lost-d">4</span>
        <span className="lost-vinyl"><i /></span>
        <span className="lost-d ghost">4</span>
      </div>
      <p className="lost-cap">Error 404 · nothing on this groove</p>
      <p className="lost-line">{note ?? 'That address isn’t in the vault.'}</p>
      <div className="lost-acts">
        <button className="lost-pill solid" onClick={() => navigate('/library')}>Open the library <span aria-hidden="true">↗</span></button>
        <button className="lost-pill ghost" onClick={() => navigate('/')}>Home</button>
      </div>
    </main>
  );
}
