import { useEffect, useRef, useState } from 'react';

/** App-Zeichen: Standort-Pin mit Ball (wie das App-Icon) */
export function AppMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <path d="M32 60S13 42 13 27a19 19 0 0 1 38 0c0 15-19 33-19 33Z" fill="#fff" />
      <circle cx="32" cy="26.5" r="11.5" fill="#fff" stroke="#144e9c" strokeWidth="2.6" />
      <path d="M32 20.8l5.4 3.9-2.1 6.3h-6.6l-2.1-6.3z" fill="#144e9c" />
      <path
        d="M28.7 31l-3.6 4.8M35.3 31l3.6 4.8M26.6 24.7l-5.6-1.8M37.4 24.7l5.6-1.8M32 20.8v-5.6"
        stroke="#144e9c"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Blendet die Kopfzeile am Handy beim Runterscrollen aus und beim Hochscrollen wieder ein –
 * mehr Platz für die Liste. Die aktuelle Höhe steht in --hdr-h (für Tagesüberschriften u. Ä.).
 */
function useHideOnScroll() {
  const [hidden, setHidden] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const y = window.scrollY;
        const desktop = window.matchMedia('(min-width: 1024px)').matches;
        const delta = y - last.current;
        if (desktop || y < 80) setHidden(false);
        else if (delta > 8) setHidden(true);
        else if (delta < -8) setHidden(false);
        if (Math.abs(delta) > 8 || y < 80) last.current = y;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('hdr-hidden', hidden);
  }, [hidden]);
  return hidden;
}

/**
 * Kopfzeile in BFV-Blau mit dem bayerischen Rautenmuster (Hellblau wie im BFV-Logo).
 * `hideOnScroll`: am Handy beim Runterscrollen ausblenden (nicht auf dem Startbildschirm).
 */
export function Header({ hideOnScroll = false }: { hideOnScroll?: boolean }) {
  const hidden = useHideOnScroll() && hideOnScroll;
  return (
    <header
      className={`sticky top-0 z-30 shrink-0 overflow-hidden bg-gradient-to-r from-bfv-800 via-bfv-700 to-bfv-700 pt-[env(safe-area-inset-top)] text-onbrand shadow-md shadow-bfv-950/10 transition-transform duration-300 lg:relative lg:translate-y-0 lg:shadow-none ${
        hidden ? '-translate-y-[calc(100%-env(safe-area-inset-top))]' : ''
      }`}
    >
      {/* Rautenmuster, zum rechten Rand hin auslaufend – rein dekorativ */}
      <svg
        className="pointer-events-none absolute inset-y-0 right-0 h-full w-2/3 text-raute"
        aria-hidden
        preserveAspectRatio="none"
      >
        <defs>
          <pattern id="rauten" width="28" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(-25)">
            <path d="M0 8 L14 0 L28 8 L14 16 Z" fill="currentColor" />
          </pattern>
          <linearGradient id="rauten-fade" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="white" stopOpacity="0" />
            <stop offset="1" stopColor="white" stopOpacity="0.55" />
          </linearGradient>
          <mask id="rauten-mask">
            <rect width="100%" height="100%" fill="url(#rauten-fade)" />
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="url(#rauten)" mask="url(#rauten-mask)" />
      </svg>
      <div className="relative flex h-14 items-center gap-2.5 px-4 sm:h-16 sm:px-5">
        <AppMark size={30} />
        <div className="min-w-0">
          <h1 className="truncate font-display text-[22px] font-bold leading-none tracking-wide sm:text-[26px]">
            BFV Spiele <span className="font-semibold text-onbrand/80">in der Nähe</span>
          </h1>
          <p className="mt-0.5 hidden text-xs text-onbrand/75 sm:block">Wer heute in deiner Gegend spielt</p>
        </div>
      </div>
    </header>
  );
}
