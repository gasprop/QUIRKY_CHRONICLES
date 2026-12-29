/**
 * The 404 page: a whole screen of 404, with the zero replaced by a spinning record.
 *
 * It is written as one self-contained file — inline styles, one webfont, no app bundle —
 * so the one page nobody plans to visit is also the fastest page on the site, and it
 * still looks like it belongs to the vault.
 */
export function notFoundPage({ site = 'https://stemv.in', font = '' } = {}) {
  const face = font
    ? `@font-face{font-family:Anton;src:url(${font}) format('woff2');font-weight:400;font-display:swap}`
    : '';
  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>Page not found · Stem Vault</title>
<meta name="description" content="Nothing is pressed at this address. Head back to the library and pull a song apart." />
<meta name="robots" content="noindex,follow" />
<meta name="theme-color" content="#e3ddcd" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/icon-192.png" />
<style>
${face}
:root{
  --bg:#e3ddcd;--ink:#1c2b29;--cream:#f3efe4;--red:#a43d30;--forest:#3f5540;--muted:#5c6259;
  --display:"Anton",Impact,"Arial Narrow",sans-serif;
  --size:min(41vw,56vh);
}
*{box-sizing:border-box}
html{background:var(--bg)}
body{
  margin:0;min-height:100svh;display:grid;place-items:center;overflow-x:hidden;color:var(--ink);
  font-family:"Helvetica Neue",Helvetica,Arial,system-ui,sans-serif;-webkit-font-smoothing:antialiased;
  background-color:var(--bg);
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .35 0 0 0 0 .3 0 0 0 0 .2 0 0 0 .22 0'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)'/%3E%3C/svg%3E");
}
a{color:inherit}
:focus-visible{outline:2px solid var(--forest);outline-offset:3px;border-radius:6px}
.lost{
  width:100%;max-width:1440px;padding:clamp(20px,4vw,48px);
  display:grid;justify-items:center;gap:clamp(16px,2.6vw,28px);text-align:center;
}
.sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

/* the number itself, edge to edge */
.big{
  display:flex;align-items:center;justify-content:space-between;width:100%;
  padding-inline:clamp(0px,.5vw,10px);rotate:-1.4deg;
  animation:swing 1.1s cubic-bezier(.2,.9,.2,1) both;
}
.d{
  font:400 var(--size)/.8 var(--display);color:var(--ink);letter-spacing:-.02em;
  text-shadow:.032em .026em 0 rgba(164,61,48,.6);
  animation:drop .9s cubic-bezier(.2,.85,.2,1) both;
}
.d.ghost{
  color:transparent;-webkit-text-stroke:.021em var(--ink);text-shadow:none;
  animation-delay:.09s;
}
.vinyl{
  position:relative;flex:0 0 auto;width:calc(var(--size)*.8);aspect-ratio:1;border-radius:50%;
  background:
    repeating-radial-gradient(circle at 50% 50%,#212b28 0 1.5px,#2b3633 1.5px 4px),
    radial-gradient(circle at 50% 50%,#1c2b29 0 40%,#101917 100%);
  box-shadow:0 0 0 2px #0e1614,0 30px 50px -26px rgba(28,43,41,.7),inset 0 0 48px rgba(0,0,0,.55);
  display:grid;place-items:center;animation:drop .9s .05s cubic-bezier(.2,.85,.2,1) both,spin 7s linear infinite;
}
.vinyl::before{
  content:"";position:absolute;inset:0;border-radius:51%;
  background:conic-gradient(from 0deg,transparent 0 12%,rgba(243,239,228,.2) 22%,transparent 34% 100%);
  mix-blend-mode:screen;
}
.vinyl i{
  width:33%;aspect-ratio:1;border-radius:50%;display:grid;place-items:center;
  background:radial-gradient(circle at 40% 35%,#fbf7ec,#e2dac4);
  box-shadow:0 0 0 1px #0e1614,0 4px 10px rgba(0,0,0,.35);
}
.vinyl i::after{content:"";width:16%;aspect-ratio:1;border-radius:50%;background:var(--red);box-shadow:0 0 0 1px rgba(0,0,0,.25)}
.big:hover .vinyl{animation-duration:drop .9s .05s cubic-bezier(.2,.85,.2,1),1.6s}

.cap{
  display:inline-flex;align-items:center;gap:.7em;margin:0;
  font-size:clamp(10px,1.4vw,12px);font-weight:800;letter-spacing:.26em;text-transform:uppercase;color:var(--muted);
}
.cap::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--red);flex:0 0 auto}
.line{margin:0;font-size:clamp(1rem,2.3vw,1.32rem);font-weight:500;letter-spacing:-.01em;max-width:32ch;text-wrap:balance}
.acts{display:flex;flex-wrap:wrap;justify-content:center;gap:10px}
.pill{
  display:inline-flex;align-items:center;gap:10px;min-height:50px;padding:0 22px;border-radius:99px;
  font-size:.95rem;font-weight:700;text-decoration:none;
  transition:transform .18s ease,background .18s ease,border-color .18s ease;
}
.pill:hover{transform:translateY(-2px)}
.pill.solid{background:var(--ink);color:var(--cream)}
.pill.solid:hover{background:var(--forest)}
.pill.ghost{border:1.5px solid rgba(28,43,41,.35)}
.pill.ghost:hover{border-color:var(--ink)}
.pill span{font-size:1.15rem;line-height:1}

.side{
  position:fixed;top:50%;margin:0;writing-mode:vertical-rl;
  font-size:9.5px;font-weight:800;letter-spacing:.3em;text-transform:uppercase;color:rgba(92,98,89,.55);
  pointer-events:none;
}
.side.l{left:14px;translate:0 -50%;rotate:180deg}
.side.r{right:14px;translate:0 -50%}
@media (max-width:760px){.side{display:none}}
@media (max-width:420px){
  .lost{gap:13px}
  .cap{font-size:9px;letter-spacing:.16em}
  .acts{width:100%}
  .pill{flex:1 1 auto;justify-content:center;min-height:46px;padding:0 16px;font-size:.88rem}
}

@keyframes spin{to{rotate:360deg}}
@keyframes drop{from{opacity:0;transform:translateY(-9%) scale(.97)}to{opacity:1;transform:none}}
@keyframes swing{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){
  .big,.d,.vinyl{animation:none}
  .pill:hover{transform:none}
}
</style>
</head>
<body>
<main class="lost">
  <h1 class="sr">Page not found</h1>
  <div class="big" aria-hidden="true">
    <span class="d">4</span>
    <span class="vinyl"><i></i></span>
    <span class="d ghost">4</span>
  </div>
  <p class="cap">Error 404 · nothing on this groove</p>
  <p class="line">That address isn’t in the vault.</p>
  <div class="acts">
    <a class="pill solid" href="/library">Open the library <span aria-hidden="true">↗</span></a>
    <a class="pill ghost" href="/">Home</a>
  </div>
</main>
<p class="side l">Side B · 00:00</p>
<p class="side r">Track 404 · <a href="${site}">${site.replace(/^https?:\/\//, '')}</a></p>
</body>
</html>
`;
}
