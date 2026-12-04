import { useEffect, useRef, useState } from 'react';

const THRESHOLD = 72;

/**
 * "Zieh zum Aktualisieren" am Handy: oben in der Liste nach unten ziehen und loslassen.
 * Blockiert das normale Scrollen nicht (nur passive Listener). Liefert den Zugweg für die Anzeige.
 */
export function usePullToRefresh(onRefresh: () => Promise<unknown>, enabled: boolean) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const start = useRef<number | null>(null);
  const pullRef = useRef(0);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    if (!enabled) return;
    const onStart = (e: TouchEvent) => {
      start.current = window.scrollY <= 0 && !document.querySelector('dialog[open]') ? e.touches[0].clientY : null;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current === null) return;
      const d = e.touches[0].clientY - start.current;
      const value = d > 0 && window.scrollY <= 0 ? Math.min(120, d * 0.5) : 0;
      pullRef.current = value;
      setPull(value);
    };
    const onEnd = () => {
      if (start.current === null) return;
      start.current = null;
      const reached = pullRef.current >= THRESHOLD;
      pullRef.current = 0;
      setPull(0);
      if (reached) {
        setRefreshing(true);
        void onRefreshRef.current().finally(() => setRefreshing(false));
      }
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    window.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, [enabled]);

  return { pull, ready: pull >= THRESHOLD, refreshing };
}
