/**
 * The quiet mark for "you know each other": they follow you. A symbol rather than a
 * sentence, because it sits in rows where a sentence would be the loudest thing there.
 */
export function MutualMark({ className = '' }: { className?: string }) {
  return (
    <span className={`mutual${className ? ` ${className}` : ''}`} title="Follows you" role="img" aria-label="Follows you">
      <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 9h11l-3-3M20 15H9l3 3" />
      </svg>
    </span>
  );
}
