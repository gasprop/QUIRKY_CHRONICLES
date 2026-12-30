import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Engine } from '../audio/engine';

// Only canvas renderers need JS theme updates. All other surfaces use CSS.
function subscribeAppearance(refresh: () => void) {
  window.addEventListener('appearancechange',refresh);
  return () => window.removeEventListener('appearancechange',refresh);
}
const darkSnapshot = () => document.documentElement.dataset.theme === 'dark';
export function useDarkMode() {
  return useSyncExternalStore(subscribeAppearance, darkSnapshot);
}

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

export function useFrame(fn: () => void,active=true) {
  const ref=useRef(fn);ref.current=fn;
  useEffect(()=>{
    let id=0;
    const tick=()=>{ref.current();if(active)id=requestAnimationFrame(tick)};
    const resume=()=>{
      cancelAnimationFrame(id);
      if(!document.hidden&&!document.documentElement.hasAttribute('data-locked'))id=requestAnimationFrame(tick);
    };
    resume();
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('vault-visibility',resume);
    return ()=>{cancelAnimationFrame(id);document.removeEventListener('visibilitychange',resume);window.removeEventListener('vault-visibility',resume)};
  },[active]);
  useEffect(()=>{if(!active&&!document.hidden)ref.current()});
}

/** True after `ms` without a touch, a mouse move or a key, while `active`. */
export function useIdle(active: boolean, ms = 10000): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    setIdle(false);
    if (!active) return;
    let timer: number | undefined;
    let held = false;
    let asleep = false;
    let last = performance.now();
    const sleep = () => {
      timer = undefined;
      if (held) return;
      const remaining = ms - (performance.now() - last);
      if (remaining > 0 || document.querySelector('dialog[open], [role="menu"]:not([hidden])')) {
        timer = window.setTimeout(sleep, Math.max(remaining, 250));
        return;
      }
      asleep = true;
      setIdle(true);
    };
    // High frequency trackpad movement only updates a timestamp.
    const wake = (event: Event) => {
      if (event.type === 'pointerdown') held = true;
      if (['pointerup','pointercancel','blur'].includes(event.type)) held = false;
      last = performance.now();
      if (asleep) { asleep = false; setIdle(false); }
      if (timer === undefined && !held) timer = window.setTimeout(sleep, ms);
    };
    timer = window.setTimeout(sleep, ms);
    const events = ['pointerdown','pointerup','pointercancel','pointermove','keydown','wheel','focusin','blur'] as const;
    events.forEach(e => window.addEventListener(e, wake, { passive:true, capture:true }));
    return () => {
      clearTimeout(timer);
      events.forEach(e => window.removeEventListener(e, wake, true));
    };
  }, [active, ms]);
  return active && idle;
}
