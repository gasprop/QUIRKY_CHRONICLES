import { Icon } from './Icon';
import { useEffect, useRef, type ReactNode } from 'react';

/** A dialog that slides up on phones and sits in the middle on bigger screens. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key==='Escape' && !e.defaultPrevented) {
          e.preventDefault();
          ref.current?.close();
        }
      }}>
      <div>
        <header><h2>{title}</h2><button className="icon" aria-label="Close" onClick={onClose}><Icon name="close" size={18}/></button></header>
        {children}
      </div>
    </dialog>
  );
}
