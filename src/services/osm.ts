/**
 * Kostenlose Ortssuche über OpenStreetMap – ohne API-Key und ohne Abrechnung.
 *
 *   1. Photon (https://photon.komoot.io) – schnell, mehrere Anfragen parallel (faire Nutzung)
 *   2. Nominatim als Reserve, falls Photon nicht erreichbar ist
 * Jeder Ort wird pro Sitzung nur einmal gesucht (viele Vereine teilen sich einen Ort).
 *
 * Nominatim-Nutzungsbedingungen (https://operations.osmfoundation.org/policies/nominatim/):
 *   - höchstens 1 Anfrage pro Sekunde  → Anfragen werden hier nacheinander mit Pause gestellt
 *   - Ergebnisse cachen                → erledigt der Cache in googleMaps.ts (30 Tage)
 *   - Quellenangabe "© OpenStreetMap-Mitwirkende" → steht in der Fußzeile
 * Für viele Nutzer gleichzeitig sollte ein eigener Geocoding-Dienst genutzt werden.
 */
import type { LatLng } from '../types/match';

const ENDPOINT = 'https://nominatim.openstreetmap.org/search';
/** Bayern als Suchrechteck (links, oben, rechts, unten) */
const BAVARIA_VIEWBOX = '8.97,50.57,13.84,47.27';
const MIN_INTERVAL_MS = 1100;

let queue: Promise<unknown> = Promise.resolve();
let lastRequest = 0;
/** Wartende Nominatim-Anfragen. Nominatim erlaubt nur 1 Anfrage/s – staut es sich, lieber
 *  einzelne Suchen überspringen, als die Erkundung minutenlang hängen zu lassen. */
let nominatimPending = 0;
const NOMINATIM_MAX_PENDING = 8;

export interface OsmPlace {
  location: LatLng;
  address?: string;
}

/** Grobe Entfernung zum Vergleichen (Grad, längenkorrigiert) – genügt zum Auswählen des nächsten Treffers. */
const roughDist = (a: LatLng, b: LatLng) => Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180));

/** Von mehreren Treffern den nächsten zu `near` nehmen (gleichnamige Orte!), sonst den ersten. */
function nearest<T extends { location: LatLng }>(hits: T[], near?: LatLng): T | null {
  if (hits.length === 0) return null;
  if (!near) return hits[0];
  return hits.reduce((best, h) => (roughDist(near, h.location) < roughDist(near, best.location) ? h : best));
}

/** Eine Nominatim-Suche, global auf max. 1 Anfrage/Sekunde gedrosselt. */
export function nominatimSearch(query: string, near?: LatLng): Promise<OsmPlace | null> {
  if (nominatimPending >= NOMINATIM_MAX_PENDING) {
    return Promise.reject(new Error('OpenStreetMap-Suche ausgelastet'));
  }
  nominatimPending++;
  const run = async (): Promise<OsmPlace | null> => {
    const wait = lastRequest + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastRequest = Date.now();

    const params = new URLSearchParams({
      q: query,
      format: 'jsonv2',
      countrycodes: 'de',
      viewbox: BAVARIA_VIEWBOX,
      bounded: '1',
      limit: near ? '5' : '1',
      'accept-language': 'de',
    });
    const res = await fetch(`${ENDPOINT}?${params}`, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`OpenStreetMap-Suche: HTTP ${res.status}`);
    const results = (await res.json()) as { lat: string; lon: string; display_name?: string }[];
    const places = results
      .map((r) => ({ location: { lat: Number(r.lat), lng: Number(r.lon) }, address: r.display_name }))
      .filter((p) => Number.isFinite(p.location.lat) && Number.isFinite(p.location.lng));
    return nearest(places, near);
  };
  const result = queue.then(run, run).finally(() => nominatimPending--);
  queue = result.catch(() => undefined);
  return result;
}

/** Vereinskürzel und Zusätze, die nicht zum Ortsnamen gehören. */
const CLUB_WORDS = new Set(
  [
    'tsv', 'sv', 'fc', 'sc', 'spvgg', 'spvg', 'asv', 'tus', 'djk', 'sg', 'fsv', 'bsc', 'esv', 'tsg', 'ssv',
    'vfb', 'vfl', 'vfr', 'tv', 'tsc', 'ft', 'fv', 'sk', 'ksv', 'psv', 'post', 'ssg', 'jfg', 'spg', 'bc', 'kv',
    'eintracht', 'germania', 'kickers', 'concordia', 'union', 'rot', 'weiss', 'weiß', 'blau', 'schwarz',
    'gruen', 'grün', 'sportfreunde', 'sportverein', 'turnverein', 'fussballclub', 'fußballclub', 'ev', 'e', 'v',
    'sportplatz', 'fussball', 'fußball', 'ii', 'iii', 'iv', 'ah',
  ].map((w) => w.toLowerCase()),
);

/**
 * Leitet aus einem Vereinsnamen den Ort ab:
 * "ASV Eggstätt" → "Eggstätt", "TSV 1865 Dachau e.V." → "Dachau",
 * "SV Rot-Weiß Unterhaching Sportplatz" → "Unterhaching", "1. FC Garmisch-Partenkirchen" → "Garmisch-Partenkirchen".
 */
export function townFromClubName(name: string): string {
  const words = name
    .replace(/\(.*?\)/g, ' ')
    .replace(/\be\.\s?V\.?/gi, ' ')
    .split(/[\s/]+/)
    .map((w) => w.replace(/^[.,;:]+|[.,;:]+$/g, ''))
    .filter(Boolean);
  const kept = words.filter((w) => {
    const lower = w.toLowerCase();
    if (/^\d+\.?$/.test(w)) return false; // Gründungsjahr, "1."
    if (CLUB_WORDS.has(lower)) return false;
    // zusammengesetzte Vereinsfarben wie "Rot-Weiß", "Blau-Gelb"
    if (lower.split('-').every((p) => CLUB_WORDS.has(p) || /^(gelb|weiss|weiß|rot|blau|schwarz|grün|gruen)$/.test(p))) {
      return false;
    }
    return true;
  });
  return kept.join(' ').trim();
}

// ─── Photon ────────────────────────────────────────────────────────────────

const PHOTON = 'https://photon.komoot.io/api/';
/** Bayern als bbox: minLon, minLat, maxLon, maxLat */
const BAVARIA_BBOX = '8.97,47.27,13.84,50.57';
const PHOTON_PARALLEL = 6;
let photonActive = 0;
const photonWaiting: (() => void)[] = [];

async function withPhotonSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (photonActive >= PHOTON_PARALLEL) await new Promise<void>((r) => photonWaiting.push(r));
  photonActive++;
  try {
    return await fn();
  } finally {
    photonActive--;
    photonWaiting.shift()?.();
  }
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: { name?: string; city?: string; postcode?: string; countrycode?: string; state?: string };
}

/**
 * Photon-Suche in Bayern. Mit `near` werden mehrere Treffer geholt und der nächste genommen –
 * sonst landet bei gleichnamigen Orten ein beliebiger irgendwo in Bayern. Bewusst ohne Photons
 * eigene lat/lon-Gewichtung: dieselbe, bewährte Anfrageform wie bisher, die Auswahl passiert hier.
 */
export function photonSearch(query: string, near?: LatLng): Promise<OsmPlace | null> {
  return withPhotonSlot(async () => {
    const params = new URLSearchParams({ q: query, limit: near ? '8' : '3', lang: 'de', bbox: BAVARIA_BBOX });
    const res = await fetch(`${PHOTON}?${params}`, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Photon: HTTP ${res.status}`);
    const json = (await res.json()) as { features?: PhotonFeature[] };
    const places: OsmPlace[] = [];
    for (const f of json.features ?? []) {
      const c = f.geometry?.coordinates;
      if (!c || (f.properties?.countrycode && f.properties.countrycode !== 'DE')) continue;
      const p = f.properties ?? {};
      places.push({
        location: { lat: c[1], lng: c[0] },
        address: [p.name, [p.postcode, p.city].filter(Boolean).join(' ')].filter(Boolean).join(', ') || undefined,
      });
    }
    return nearest(places, near);
  });
}

export interface PlaceSuggestion {
  label: string;
  detail?: string;
  location: LatLng;
}

/** Vorschläge beim Tippen (Photon, nur Bayern). */
export function photonSuggest(query: string, signal?: AbortSignal): Promise<PlaceSuggestion[]> {
  return withPhotonSlot(async () => {
    const params = new URLSearchParams({ q: query, limit: '6', lang: 'de', bbox: BAVARIA_BBOX });
    const res = await fetch(`${PHOTON}?${params}`, { headers: { Accept: 'application/json' }, signal });
    if (!res.ok) throw new Error(`Photon: HTTP ${res.status}`);
    const json = (await res.json()) as { features?: PhotonFeature[] };
    const seen = new Set<string>();
    const out: PlaceSuggestion[] = [];
    for (const f of json.features ?? []) {
      const c = f.geometry?.coordinates;
      const p = f.properties ?? {};
      if (!c || !p.name || (p.countrycode && p.countrycode !== 'DE')) continue;
      const detail = [p.postcode, p.city && p.city !== p.name ? p.city : ''].filter(Boolean).join(' ');
      const key = `${p.name}|${detail}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ label: p.name, detail: detail || undefined, location: { lat: c[1], lng: c[0] } });
    }
    return out;
  });
}

// ─── Kombiniert, mit Ortscache ─────────────────────────────────────────────

const townCache = new Map<string, Promise<OsmPlace | null>>();

/**
 * Photon, bei Fehler Nominatim. Gleiche Suchbegriffe (in derselben Gegend) werden zusammengelegt.
 * `near`: gleichnamige Orte zugunsten dieses Punkts auflösen.
 */
export function openSearch(query: string, near?: LatLng): Promise<OsmPlace | null> {
  const area = near ? `@${(Math.round(near.lat * 2) / 2).toFixed(1)},${(Math.round(near.lng * 2) / 2).toFixed(1)}` : '';
  const key = `${query.trim().toLowerCase()}${area}`;
  const hit = townCache.get(key);
  if (hit) return hit;
  const value = (async () => {
    try {
      return await photonSearch(query, near);
    } catch (err) {
      console.info('[OpenStreetMap] Photon nicht erreichbar, nutze Nominatim:', err);
      return nominatimSearch(query, near);
    }
  })();
  townCache.set(key, value);
  value.catch(() => townCache.delete(key)); // Fehler nicht merken
  return value;
}

// ─── Freie Ortssuche ohne Google (Ersatz für die Google-Vorschläge) ─────────

/** Sucht einen Ort/PLZ in Bayern über OpenStreetMap. */
export async function searchTownFree(query: string): Promise<{ location: LatLng; label: string } | null> {
  const q = query.trim();
  if (!q) return null;
  const { placeIndexWithin, lookupPlace } = await import('./placeIndex');
  if (!/\d/.test(q)) {
    const index = await placeIndexWithin(4000);
    const hit = index ? lookupPlace(index, q) : null;
    if (hit) return { location: hit, label: q };
  }
  const found = await openSearch(q);
  return found ? { location: found.location, label: found.address ?? q } : null;
}
