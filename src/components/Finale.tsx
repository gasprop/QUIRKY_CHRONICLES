/** The end of the home page, set like a poster: huge lettering and a listener lost in the song. Nothing in it runs in script. */
export function Finale() {
  return (
    <footer className="finale" aria-label="End of side A">
      <h2 aria-label="Play it again"><span>PLAY IT</span><span>AGAIN</span></h2>
      <img src="/listener.webp" width={832} height={1200} loading="lazy" decoding="async" alt="Man in red headphones sitting on a speaker with a guitar, eyes closed" />
      {/* a record lying like a lake on a map, with a pin in it */}
      <svg className="finale-mark" viewBox="0 0 160 130" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeLinecap="round">
          <path d="M14 92C10 72 40 62 66 66S118 56 142 74S140 112 108 114S70 126 44 116S18 108 14 92Z" strokeWidth="1.3" />
          <path d="M26 92C24 78 46 72 68 75S112 67 130 80S126 104 102 105S72 115 52 107S28 104 26 92Z" strokeWidth="1.1" />
          <path d="M40 91C40 82 56 80 72 82S104 76 116 86S110 97 94 97S72 104 60 99S40 98 40 91Z" strokeWidth=".9" />
          <path d="M2 94C0 62 34 50 64 54S126 40 154 68" strokeWidth=".7" strokeDasharray="3 5" />
        </g>
        <ellipse cx="78" cy="90" rx="20" ry="8" fill="currentColor" /><ellipse cx="78" cy="90" rx="6" ry="2.4" fill="#e0a93c" />
        <path d="M78 89L86 56" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <g fill="#a43d30" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
          <path d="M76 50l24 7c2 6-2 9-6 8l-16-5c-4-1-5-6-2-10Z" /><path d="M85 34l14 4-5 20-14-4Z" /><ellipse cx="94" cy="33" rx="13" ry="6" transform="rotate(16 94 33)" />
        </g>
      </svg>
      <div className="finale-note">
        <p className="eyebrow">End of side A</p>
        <p>Flip the record. There is more in the vault.</p>
      </div>
      <button className="cta" onClick={() => scrollTo({ top: 0, behavior: 'smooth' })}>Back to top <span aria-hidden="true">↑</span></button>
    </footer>
  );
}
