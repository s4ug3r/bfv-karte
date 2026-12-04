import { useEffect, useState } from 'react';
import { clubLogoUrl } from '../../services/bfv/bfvClient';
import { townFromClubName } from '../../services/osm';
import { clubName } from '../../utils/favorites';
import { hashString } from '../../utils/text';

interface Props {
  clubId?: string;
  /** Mannschafts- oder Vereinsname – für das Kürzel, falls es kein Wappen gibt */
  name: string;
  size?: number;
  /** Verein hat sein Wappen gesperrt → nur Kürzel */
  hidden?: boolean;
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
 * Vereinswappen vom BFV (nur, wenn der Verein es nicht gesperrt hat). Der Browser lädt es erst,
 * wenn es ins Bild kommt; ohne Wappen oder bei Ladefehler erscheint das Kürzel.
 */
export function ClubLogo({ clubId, name, size = 22, hidden = false }: Props) {
  const url = clubId && !hidden ? clubLogoUrl(clubId) : null;
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);

  return (
    <span className="inline-flex shrink-0" style={{ width: size, height: size }}>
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
