const PATHS = {
  settings: <><g strokeWidth="1.7"><path d="M10.25 2h3.5l.52 2.36 1.49.62 2.04-1.3 2.52 2.52-1.3 2.04.62 1.49 2.36.52v3.5l-2.36.52-.62 1.49 1.3 2.04-2.52 2.52-2.04-1.3-1.49.62-.52 2.36h-3.5l-.52-2.36-1.49-.62-2.04 1.3-2.52-2.52 1.3-2.04-.62-1.49L2 13.75v-3.5l2.36-.52.62-1.49-1.3-2.04L6.2 3.68l2.04 1.3 1.49-.62Z"/><circle cx="12" cy="12" r="3.7"/></g></>,
  home: <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />,
  library: <path d="M4 4v16M9 4v16M14 5l5 14" />,
  listen: <path d="M4 15v-2a8 8 0 0116 0v2M4 14h3v6H5a1 1 0 01-1-1zM20 14h-3v6h2a1 1 0 001-1z" />,
  play: <path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none" />,
  pause: <path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" fill="currentColor" stroke="none" />,
  prev: <path d="M18 5v14L8 12zM6 5v14" fill="currentColor" />,
  next: <path d="M6 5v14l10-7zM18 5v14" fill="currentColor" />,
  back: <path d="M4 12a8 8 0 108-8H8M10 1L7 4l3 3" />,
  forward: <path d="M20 12a8 8 0 11-8-8h4M14 1l3 3-3 3" />,
  mic: <path d="M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3zM6 11a6 6 0 0012 0M12 17v4M9 21h6" />,
  video: <path d="M3 6h12v12H3zM15 10l6-3v10l-6-3" />,
  mixer: <path d="M5 4v16M12 4v16M19 4v16M3 9h4M10 15h4M17 8h4" />,
  loop: <path d="M17 3l3 3-3 3M20 6H8a4 4 0 00-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 004-4v-1" />,
  files: <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />,
  down: <path d="M6 9l6 6 6-6" />,
  heart: <path d="M12 20s-8-4.9-8-11a4.4 4.4 0 018-2.5A4.4 4.4 0 0120 9c0 6.1-8 11-8 11z" />,
  heartFull: <path d="M12 20s-8-4.9-8-11a4.4 4.4 0 018-2.5A4.4 4.4 0 0120 9c0 6.1-8 11-8 11z" fill="currentColor" />,
  share: <path d="M12 15V4M7 8l5-5 5 5M6 12H5v9h14v-9h-1" />,
  // round again: most of a circle, a solid arrowhead, and a little play inside
  replay: <><path d="M12 4.8a7.7 7.7 0 11-7.3 5.3" strokeWidth="2.4" /><path d="M13 1.2v7.2L7.4 4.8zM10.2 9.4v6.4l5.2-3.2z" fill="currentColor" stroke="none" /></>,
  shuffle: <path d="M3 7h3c6 0 6 10 12 10h3M3 17h3c2.5 0 3.8-1.6 5-3.6M13 10.6C14.2 8.6 15.5 7 18 7h3M18 4l3 3-3 3M18 14l3 3-3 3" />,
  repeat: <path d="M17 3l3 3-3 3M20 6H8a4 4 0 00-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 004-4v-1" />,
  repeatOne: <path d="M17 3l3 3-3 3M20 6H8a4 4 0 00-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 004-4v-1M11 10l1.5-1v6" />,
  queue: <path d="M4 6h16M4 11h16M4 16h9M17 14v6l4-3z" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3.6" />,
  live: <path d="M3 10v4M7.5 6.5v11M12 3v18M16.5 7.5v9M21 10.5v3" />,
  // a record resting against its sleeve
  art: <path d="M8 15H3V3h12v5M15 9a6 6 0 110 12 6 6 0 010-12zM15 15h.01" />,
  shrink: <path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" />,
  playlist: <path d="M4 6h11M4 11h11M4 16h6M19 8v9M19 8l2 1.5M19 17a2.3 2.3 0 11-4.6 0 2.3 2.3 0 014.6 0z" />,
  line: <path d="M4 8h16M4 13h7M16 14l3 3-3 3M19 17h-4a2 2 0 010-4" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  expand: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M4 12.5l5 5L20 6.5" />,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21" /></>,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />,
  grip: <path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" strokeWidth="3.4" />,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></>,
  download: <path d="M12 3v11M7.5 10.5L12 15l4.5-4.5M4 19h16" />,
  copy: <><path d="M9 9h11v11H9zM4 15V4h11" /></>,
  up: <path d="M5 15l7-7 7 7" />,
  edit: <path d="M4 20h4L19.5 8.5a2.1 2.1 0 00-3-3L5 17zM13.5 6.5l3 3" />,
  users: <><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5M16 5.2a3.2 3.2 0 010 5.9M17.5 14.3c2 .7 3 2.3 3 4.7" /></>,
  user: <><circle cx="12" cy="8" r="3.6" /><path d="M5 20c0-3.8 3.1-6 7-6s7 2.2 7 6" /></>,
  trophy: <path d="M7 4h10v5a5 5 0 01-10 0zM7 5H4a2 2 0 002 4M17 5h3a2 2 0 01-2 4M12 14v3M8.5 20h7M12 17v3" />,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M4 4l16 16M9.9 5.9A9.6 9.6 0 0112 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 01-2.7 3.3M6.1 8A16.4 16.4 0 002.5 12S6 18.5 12 18.5c1.2 0 2.3-.3 3.3-.7" /></>,
  key: <><circle cx="8" cy="15" r="4.5" /><path d="M11.2 11.8L20 3M16 5l3 3M13.5 7.5l2.5 2.5" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="9.5" rx="1.5" /><path d="M8 10.5V7a4 4 0 018 0v3.5" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.4 3.9 5.3 3.9 8.5s-1.4 6.1-3.9 8.5c-2.5-2.4-3.9-5.3-3.9-8.5s1.4-6.1 3.9-8.5z" /></>,
  out: <path d="M14 4h5v16h-5M4 12h11M11 8l4 4-4 4" />,
  pin: <path d="M12 17v5M9 10.8a2 2 0 01-1.1 1.8l-1.8.9A2 2 0 005 15.3V16a1 1 0 001 1h12a1 1 0 001-1v-.7a2 2 0 00-1.1-1.8l-1.8-.9A2 2 0 0115 10.8V6h1a2 2 0 000-4H8a2 2 0 000 4h1z" />,
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
