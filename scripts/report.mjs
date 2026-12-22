// Mirrors every PASS / FAIL / NOTE line into GitHub Actions annotations. One annotation holds about 4 KB,
// so long reports are split (GitHub keeps at most ten per step).
if (process.env.GITHUB_ACTIONS) {
  const lines = [];
  const log = console.log;
  console.log = (...args) => { lines.push(args.join(' ').replace(/[\r\n]+/g, ' ').replaceAll('%', '%25')); log(...args); };
  process.on('exit', () => {
    const chunks = [''];
    for (const line of lines) {
      if (chunks.at(-1).length + line.length > 3500) chunks.push('');
      chunks[chunks.length - 1] += `${line}%0A`;
    }
    chunks.slice(0, 10).forEach((chunk, i) => log(`::notice title=results ${i + 1}::${chunk}`));
  });
}
