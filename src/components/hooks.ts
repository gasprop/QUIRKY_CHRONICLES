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
