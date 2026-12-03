/**
 * Vereinsverzeichnis aller BFV-Vereine (beim Build erzeugt, siehe scripts/fetch-clubs.mjs).
 * Damit startet die Erkundung direkt bei den Vereinen in der Nähe des Nutzers.
 */
import type { LatLng } from '../../types/match';
import { haversineKm } from '../../utils/distance';
import { townFromClubName } from '../osm';
import { lookupPlace, type PlaceIndex } from '../placeIndex';

/** [Vereins-ID, Vereinsname, eine Mannschafts-ID] */
export type DirectoryEntry = [string, string, string];

let loading: Promise<DirectoryEntry[] | null> | null = null;

/** Lädt das Verzeichnis von der eigenen Seite; null, wenn es fehlt (dann bisherige Erkundung). */
export function loadClubDirectory(): Promise<DirectoryEntry[] | null> {
  loading ??= (async () => {
    try {
      const res = await fetch('/data/vereine-bayern.json');
      if (!res.ok) return null;
      const text = await res.text();
      if (text.trimStart().startsWith('<')) return null; // Hoster liefert die App statt der Datei
      const data = JSON.parse(text) as unknown;
      if (!Array.isArray(data)) return null;
      const entries = data.filter(
        (e): e is DirectoryEntry =>
          Array.isArray(e) && e.length >= 3 && e.every((x) => typeof x === 'string' && x.length > 0),
      );
      return entries.length > 100 ? entries : null;
    } catch {
      return null;
    }
  })();
  const result = loading;
  void result.then((r) => {
    if (!r) loading = null; // später erneut versuchen
  });
  return result;
}

export interface NearbyClub {
  id: string;
  name: string;
  teamId: string;
  /** grobe Lage (Ortsmitte aus dem Vereinsnamen) */
  location: LatLng;
}

/**
 * Vereine, deren Ort (aus dem Vereinsnamen) im Umkreis liegt. Grob – genau verortet und erkundet
 * werden sie danach von der normalen Erkundung. Gleichnamige Orte werden zugunsten des Mittelpunkts
 * aufgelöst; einzelne Fehlgriffe fallen später auf, weil ihre Gegner weit weg spielen.
 */
export function clubsNearFromDirectory(
  entries: DirectoryEntry[],
  places: PlaceIndex,
  center: LatLng,
  limitKm: number,
): NearbyClub[] {
  const out: NearbyClub[] = [];
  for (const [id, name, teamId] of entries) {
    const town = townFromClubName(name);
    const p = lookupPlace(places, town || name, center);
    if (p && haversineKm(center, p) <= limitKm) out.push({ id, name, teamId, location: p });
  }
  return out.sort((a, b) => haversineKm(center, a.location) - haversineKm(center, b.location));
}
