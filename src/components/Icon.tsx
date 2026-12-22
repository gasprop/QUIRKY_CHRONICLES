const PATHS = {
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
  expand: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
