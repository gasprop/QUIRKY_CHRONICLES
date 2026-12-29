import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Engine } from '../audio/engine';

/** Re-renders whenever the engine's state changes. */
export function useEngine(engine: Engine): number {
  const [store] = useState(() => {
    let version = 0;
    return {
      subscribe: (cb: () => void) => engine.subscribe(() => { version++; cb(); }),
      get: () => version,
    };
  });
  return useSyncExternalStore(store.subscribe, store.get);
}

export function useFrame(fn: () => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    let id = requestAnimationFrame(function tick() {
      ref.current();
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, []);
}

/** True after `ms` without a touch, a mouse move or a key, while `active`. */
export function useIdle(active: boolean, ms = 10000): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    setIdle(false);
    if (!active) return;
    let timer = setTimeout(() => setIdle(true), ms);
    const wake = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), ms);
      setIdle(false);
    };
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;
    events.forEach((e) => addEventListener(e, wake, { passive: true }));
    return () => { clearTimeout(timer); events.forEach((e) => removeEventListener(e, wake)); };
  }, [active, ms]);
  return idle;
}
