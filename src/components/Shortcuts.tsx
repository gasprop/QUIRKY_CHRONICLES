import { forwardRef } from 'react';

const KEYS: [string, string][] = [
  ['Ctrl / ⌘ K','Find a song'],['Ctrl / ⌘ F','Find lyrics'],['Ctrl / ⌘ Z','Undo playlist edit'],['M','Mute or unmute'],['↑ ↓','Master volume'],
  ['Space', 'Play or pause'], ['← →', 'Back or forward 5 seconds'], [', .', 'Previous or next lyric line'], ['R', 'Repeat this line'],
  ['A  B', 'Set loop start and end'], ['L', 'Loop on or off'], ['S', 'Sync lyrics'], ['F', 'Favourite'], ['Q', 'Queue'], ['V', 'Living artwork'], ['?', 'This list'],
];

export const Shortcuts = forwardRef<HTMLDialogElement>(function Shortcuts(_, ref) {
  return (
    <dialog ref={ref} className="shortcuts" aria-label="Keyboard shortcuts" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <form method="dialog">
        <h2>Keyboard shortcuts</h2>
        <dl>{KEYS.map(([k, what]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{what}</dd></div>)}</dl>
        <button className="btn">Close</button>
      </form>
    </dialog>
  );
});
