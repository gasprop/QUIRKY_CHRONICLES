// Mirrors every PASS / FAIL / NOTE line into one GitHub Actions annotation.
if (process.env.GITHUB_ACTIONS) {
  const lines = [];
  const log = console.log;
  console.log = (...args) => { lines.push(args.join(' ')); log(...args); };
  process.on('exit', () => log(`::notice title=results::${lines.join('%0A').replace(/\r|\n/g, ' ')}`));
}
