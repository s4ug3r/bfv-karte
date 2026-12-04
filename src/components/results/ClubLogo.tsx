import { useEffect, useRef, useState } from 'react';
import { cachedClubLogo, loadClubLogo } from '../../services/bfv/clubLogos';
import { townFromClubName } from '../../services/osm';
import { clubName } from '../../utils/favorites';
import { hashString } from '../../utils/text';

interface Props {
  clubId?: string;
  /** Mannschafts- oder Vereinsname – für das Kürzel, falls es kein Wappen gibt */
  name: string;
  size?: number;
}

/** Farbiges Kürzel aus dem Ortsnamen ("TSV Traunreut" → "Tr"), Farbe fest je Verein. */
function Initials({ name, size }: { name: string; size: number }) {
  const club = clubName(name);
  const base = townFromClubName(club) || club;
  const letters = base.replace(/[^\p{L}]/gu, '').slice(0, 2) || '?';
  const hue = parseInt(hashString(club), 36) % 360;
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full font-sans font-bold text-onbrand"
      style={{ width: size, height: size, fontSize: size * 0.42, background: `hsl(${hue} 42% 42%)` }}
    >
      {letters.charAt(0).toUpperCase() + letters.slice(1).toLowerCase()}
    </span>
  );
}

/**
 * Vereinswappen (nur vom Verein freigegebene, über die BFV-Schnittstelle). Lädt erst, wenn es
 * sichtbar wird; ohne Wappen oder bei Ladefehler erscheint das Kürzel.
 */
export function ClubLogo({ clubId, name, size = 22 }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const [url, setUrl] = useState<string | undefined>(() => (clubId ? cachedClubLogo(clubId) : ''));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!clubId || url !== undefined) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    let cancelled = false;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        io.disconnect();
        void loadClubLogo(clubId).then((u) => !cancelled && setUrl(u));
      },
      { rootMargin: '200px' },
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [clubId, url]);

  return (
    <span ref={ref} className="inline-flex shrink-0" style={{ width: size, height: size }}>
      {url && !failed ? (
        <img
          src={url}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="rounded-full bg-[#fff] object-contain p-px ring-1 ring-slate-200"
          style={{ width: size, height: size }}
        />
      ) : (
        <Initials name={name} size={size} />
      )}
    </span>
  );
}
