/**
 * Teilen-Links in die App: https://…/?spiel=<ID>&lat=…&lng=…&ort=…
 * Öffnet die App am Spielort und zeigt direkt die Details des Spiels – auch bei jemandem,
 * der die App noch nie benutzt hat (Ort kommt aus dem Link).
 */
import { townFromClubName } from '../services/osm';
import { clubNameFromTeam } from '../services/providers/bfvWidgetProvider';
import type { SelectedLocation } from '../types/filters';
import type { Match } from '../types/match';

export interface SharedLink {
  matchId?: string;
  location?: SelectedLocation;
}

export function buildShareUrl(m: Match, origin: string): string {
  const params = new URLSearchParams({ spiel: m.id });
  const loc = m.venue.location;
  if (loc) {
    params.set('lat', loc.lat.toFixed(4));
    params.set('lng', loc.lng.toFixed(4));
    const ort = m.venue.city || townFromClubName(clubNameFromTeam(m.homeTeam));
    if (ort) params.set('ort', ort);
  }
  return `${origin.replace(/\/$/, '')}/?${params}`;
}

/** Liest einen Teilen-Link. Ungültige Werte werden ignoriert (Links können verstümmelt ankommen). */
export function parseShareLink(search: string): SharedLink | null {
  const params = new URLSearchParams(search);
  const rawId = params.get('spiel')?.trim();
  const matchId = rawId && /^[\w-]{1,120}$/.test(rawId) ? rawId : undefined;
  const lat = Number(params.get('lat'));
  const lng = Number(params.get('lng'));
  // grob Süddeutschland – schützt vor Tippfehlern im Link
  const validLoc = Number.isFinite(lat) && Number.isFinite(lng) && lat > 46 && lat < 52 && lng > 7 && lng < 15;
  const label = (params.get('ort') ?? '').replace(/[<>]/g, '').trim().slice(0, 80) || 'Geteiltes Spiel';
  const location: SelectedLocation | undefined = validLoc ? { lat, lng, label, source: 'search' } : undefined;
  return matchId || location ? { matchId, location } : null;
}
