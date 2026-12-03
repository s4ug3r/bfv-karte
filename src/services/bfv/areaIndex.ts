/**
 * Lokales Verzeichnis der erkundeten Umgebung: Vereine mit Ort und Mannschaften.
 *
 * Die BFV-Schnittstelle kennt keine Umkreissuche. Die App baut sich deshalb einmalig ein
 * Verzeichnis auf (siehe discovery.ts) und speichert es im Browser. Danach reicht
 * Standort + Radius, um alle Mannschaften – und damit alle Spiele – im Umkreis zu finden.
 */
import { config } from '../../config';
import type { LatLng } from '../../types/match';
import { haversineKm } from '../../utils/distance';
import { readJson, removeKey, writeJson } from '../../utils/storage';

export interface AreaTeam {
  id: string;
  name?: string;
  /** Mannschaftsart laut BFV, z. B. "Herren", "C-Junioren" */
  type?: string;
}

export interface AreaClub {
  id: string;
  name: string;
  /** undefined = noch nicht gesucht, null = nicht gefunden */
  location?: LatLng | null;
  address?: string;
  locatedAt?: number;
  /** Mannschaften (gefüllt, sobald der Verein "erkundet" wurde) */
  teams?: AreaTeam[];
  expandedAt?: number;
  /** IDs der Gegner-Vereine aus den Spielplänen – die Kanten des Erkundungsgraphen */
  neighbors?: string[];
  /** true, wenn der Ort nicht gefunden wurde und der gewählte Standort angenommen ist (nur Startverein) */
  locationAssumed?: boolean;
}

/** Kennzahlen der letzten Erkundung – zur Fehlersuche in der App sichtbar. */
export interface DiscoveryStats {
  at: number;
  clubsExpanded: number;
  clubsLocated: number;
  clubsNotLocated: number;
  teamsLoaded: number;
  teamErrors: number;
  matchesSeen: number;
  opponentsWithoutClubId: number;
  opponentsResolvedViaTeam: number;
  clubsInRadius: number;
  /** Vereine, die laut Vereinsverzeichnis im Umkreis liegen (Startpunkte); undefined = kein Verzeichnis */
  directoryClubs?: number;
  /** Letzter Google-Fehler während der Erkundung (z. B. fehlende API-Freigabe) */
  googleError?: string | null;
  /** Womit die Vereine verortet wurden */
  locator?: 'Google' | 'OpenStreetMap';
  durationSec?: number;
  bfvRequests?: number;
  bfvAvgMs?: number;
  locateRequests?: number;
  /** Ortsverzeichnis Bayern: true/'voll' = alle Orte, 'basis' = Städte und Gemeinden, false = keins */
  placeIndex?: boolean | 'voll' | 'basis';
  locateAvgMs?: number;
}

export interface CoveredArea extends LatLng {
  radiusKm: number;
  at: number;
}

export interface AreaIndex {
  version: 1;
  clubs: Record<string, AreaClub>;
  covered: CoveredArea[];
  updatedAt: number;
  lastRun?: DiscoveryStats;
  /** Stand des Verortungsverfahrens, mit dem das Verzeichnis gebaut wurde (siehe AREA_ALGO). */
  algo?: number;
}

/**
 * 2 = gleichnamige Orte werden über den Gegner-Verein aufgelöst (Version 3.2). Verzeichnisse, die
 * mit OpenStreetMap ohne diese Regel gebaut wurden, können Vereine an falschen Orten enthalten
 * (z. B. "FC Lindach" aus Unterfranken am Chiemsee) und werden einmalig neu erkundet.
 * Mit Google gebaute Verzeichnisse sind davon nicht betroffen und bleiben erhalten.
 * 3 = auch die Einzelsuche im Netz (Photon/Nominatim) nimmt den Treffer nahe dem Gegner (Version 3.3).
 * 4 = Start über das Vereinsverzeichnis direkt in der Nähe statt Wanderung (Version 3.5).
 */
export const AREA_ALGO = 4;

// v2: frühere Version konnte einen Umkreis fälschlich als erkundet markieren → neu anfangen
const STORAGE_KEY = 'bfv.area.v3';

export const emptyIndex = (): AreaIndex => ({ version: 1, clubs: {}, covered: [], updatedAt: 0 });

export function loadAreaIndex(): AreaIndex {
  const stored = readJson<AreaIndex | null>(STORAGE_KEY, null);
  if (!stored || stored.version !== 1 || typeof stored.clubs !== 'object') return emptyIndex();
  if ((stored.algo ?? 0) < AREA_ALGO && stored.lastRun?.locator === 'OpenStreetMap') return emptyIndex();
  return stored;
}

export function saveAreaIndex(index: AreaIndex): void {
  writeJson(STORAGE_KEY, index);
}

export function clearAreaIndex(): void {
  removeKey(STORAGE_KEY);
}

const isFresh = (at: number | undefined, now = Date.now()) => !!at && now - at < config.cache.areaIndexTtlMs;

/** Ist der Kreis (center, radiusKm) vollständig von einer frischen Erkundung abgedeckt? */
export function isAreaCovered(index: AreaIndex, center: LatLng, radiusKm: number, now = Date.now()): boolean {
  return index.covered.some((a) => isFresh(a.at, now) && haversineKm(a, center) + radiusKm <= a.radiusKm + 0.5);
}

/** Erkundete Vereine (mit Ort und Mannschaften) im Umkreis. */
export function clubsInRadius(index: AreaIndex, center: LatLng, radiusKm: number): AreaClub[] {
  return Object.values(index.clubs).filter(
    (c) => c.location && c.teams && c.teams.length > 0 && haversineKm(center, c.location) <= radiusKm,
  );
}

export function indexStats(index: AreaIndex) {
  const clubs = Object.values(index.clubs).filter((c) => c.teams && c.teams.length > 0);
  return { clubs: clubs.length, teams: clubs.reduce((n, c) => n + (c.teams?.length ?? 0), 0) };
}

/**
 * Grobe Schätzung der Erkundungsdauer. Annahmen: ~0,07 Vereine pro km² (Bayern), je Verein
 * ~10 BFV-Anfragen (6 parallel, ~0,4 s), dazu ~2 Vereine verorten.
 */
export function estimateMinutes(radiusKm: number): number {
  const clubs = Math.PI * radiusKm * radiusKm * 0.07;
  // Verorten: ~2 Vereine je Verein im Umkreis, meist über Photon (4 parallel, ~0,5 s)
  const seconds = (clubs * 10 * 0.4) / 6 + (clubs * 2 * 0.5) / 4;
  return Math.max(1, Math.round(seconds / 60));
}

export { isFresh };
