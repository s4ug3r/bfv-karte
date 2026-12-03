/**
 * Automatische Umgebungserkundung.
 *
 * Idee: Vereine bilden einen Graphen – zwei Vereine sind verbunden, wenn ihre Mannschaften
 * gegeneinander spielen. Ausgehend von einem Startpunkt (ein Verein, eine Mannschaft oder
 * eine Liga aus der Nähe) läuft die Erkundung wie eine Breitensuche:
 *
 *   Verein → alle Mannschaften (bfv.de-Vereinsseite) → deren Spielpläne (bfv-api)
 *          → Gegner-Vereine → verorten (Google Places) → liegt der Verein im Umkreis?
 *               ja  → ebenfalls erkunden
 *               nein → merken, aber nicht weiter verfolgen
 *
 * Da Ligen regional organisiert sind, erreicht man so praktisch alle Vereine im Umkreis.
 * Das Ergebnis landet im AreaIndex (localStorage) und wird 30 Tage wiederverwendet.
 */
import type { LatLng } from '../../types/match';
import { haversineKm } from '../../utils/distance';
import { clearLastGoogleError, findPlace, findTownCoarse, getLastGoogleError, isGoogleMapsLoaded, isUsingOsmFallback } from '../googleMaps';
import { getPlaceIndexKind, loadPlaceIndex, placeIndexWithin, setPlaceBias } from '../placeIndex';
import { townFromClubName } from '../osm';
import { clubNameFromTeam } from '../providers/bfvWidgetProvider';
import type { AreaClub, AreaIndex, DiscoveryStats } from './areaIndex';
import { AREA_ALGO, clubsInRadius, isFresh } from './areaIndex';
import { clubsNearFromDirectory, loadClubDirectory } from './clubDirectory';
import {
  fetchClubForTeam,
  fetchClubName,
  fetchClubTeamIds,
  fetchCompetitionTeams,
  fetchTeamMatchesCached,
  type BfvMatch,
} from './bfvClient';
import type { ParsedSourceInput } from './sources';

/** Vereine knapp außerhalb des Radius werden mit erkundet, damit keine Lücken am Rand entstehen. */
const EDGE_MARGIN_KM = 3;
/** Sicherheitsgrenze gegen ausufernde Erkundungen. */
const MAX_CLUBS = 800;
/** Weiter auseinander spielen Gegner praktisch nie (auch Bayernliga Nord/Süd bleibt darunter). */
const MAX_OPPONENT_KM = 150;
/** Höchstzahl an Schritten, um von einem entfernten Startverein in die gewählte Gegend zu wandern. */
const MAX_WALK_HOPS = 40;
/** Vereine, die grob (Ortsname) so nah liegen, werden auf der Wanderung genau verortet. */
const WALK_PRECISE_MARGIN_KM = 15;
/** Parallel erkundete Vereine (je Verein zusätzlich 2 parallele Spielplan-Abfragen) – schont den BFV. */
const CONCURRENCY = 6;
/** Parallele Spielplan-Abfragen je Verein */
const TEAM_CONCURRENCY = 4;

export interface DiscoveryProgress {
  /** erkundete Vereine */
  done: number;
  /** noch zu erkundende Vereine im Umkreis */
  queued: number;
  /** gefundene Mannschaften */
  teams: number;
  /** aktueller Schritt, für die Anzeige */
  step: string;
}

export interface DiscoveryOptions {
  index: AreaIndex;
  center: LatLng;
  radiusKm: number;
  /** Startpunkt; optional, wenn das Verzeichnis schon Vereine in der Nähe kennt. */
  seed?: ParsedSourceInput & { kind?: 'team' | 'competition' | 'club' };
  /**
   * Eingebaute Startpunkte irgendwo in Bayern – nur genutzt, wenn weder ein Startpunkt angegeben
   * ist noch das Verzeichnis Vereine kennt. Die Erkundung wandert von dort in die gewählte Gegend.
   */
  fallbackSeeds?: ParsedSourceInput[];
  signal: AbortSignal;
  onProgress: (p: DiscoveryProgress) => void;
  /** Zwischenstände speichern (z. B. alle 10 Vereine), damit ein Abbruch nichts verliert */
  onCheckpoint?: (index: AreaIndex) => void;
  deps?: Partial<DiscoveryDeps>;
}

export class DiscoveryError extends Error {}

/** Externe Abhängigkeiten – austauschbar für Tests. */
export interface DiscoveryDeps {
  fetchClubName: typeof fetchClubName;
  fetchClubTeamIds: typeof fetchClubTeamIds;
  fetchCompetitionTeams: typeof fetchCompetitionTeams;
  fetchTeamMatches: typeof fetchTeamMatchesCached;
  fetchClubForTeam: typeof fetchClubForTeam;
  /** Ort eines Vereins suchen (Google Places), z. B. "TSV 1865 Dachau Sportplatz" */
  locate: (query: string, near?: LatLng) => Promise<{ location: LatLng; address?: string } | null>;
  /** Grobe Verortung ohne Kosten (nur Ortsname); undefined = nicht verfügbar. */
  locateCoarse: (clubName: string, near?: LatLng) => Promise<LatLng | null | undefined>;
  /** Vereine im Umkreis laut Vereinsverzeichnis (null = kein Verzeichnis vorhanden). */
  nearbyFromDirectory: (center: LatLng, limitKm: number) => Promise<{ id: string; name: string; teamId: string }[] | null>;
}

/** Standard: beim Build erzeugtes Vereinsverzeichnis + Ortsverzeichnis Bayern. */
async function nearbyFromDirectoryDefault(center: LatLng, limitKm: number) {
  const [entries, places] = await Promise.all([loadClubDirectory(), placeIndexWithin(30_000)]);
  if (!entries || !places) return null;
  return clubsNearFromDirectory(entries, places, center, limitKm);
}

const defaultDeps: DiscoveryDeps = {
  fetchClubName,
  fetchClubTeamIds,
  fetchCompetitionTeams,
  fetchTeamMatches: fetchTeamMatchesCached,
  fetchClubForTeam,
  locate: findPlace,
  locateCoarse: findTownCoarse,
  nearbyFromDirectory: nearbyFromDirectoryDefault,
};

async function pool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await fn(items[next++]);
    }),
  );
}

function throwIfAborted(signal: AbortSignal) {
  if (signal.aborted) throw new DOMException('Erkundung abgebrochen', 'AbortError');
}

export async function discoverArea(opts: DiscoveryOptions): Promise<AreaIndex> {
  const { center, radiusKm, signal } = opts;
  const deps = { ...defaultDeps, ...opts.deps };
  if (!opts.deps?.locate) {
    clearLastGoogleError();
    // Gleichnamige Orte zugunsten der Nähe auflösen; Ortsverzeichnis schon im Hintergrund laden
    setPlaceBias(center);
    void loadPlaceIndex();
  }
  // Arbeitskopie – das gespeicherte Verzeichnis wird erst über Checkpoints/Ergebnis ersetzt
  const index: AreaIndex = structuredClone(opts.index);
  index.algo = AREA_ALGO; // auch Zwischenstände (Checkpoints) tragen den neuen Stand
  const now = Date.now();
  const startedAt = now;
  const limitKm = radiusKm + EDGE_MARGIN_KM;

  const queue: string[] = [];
  const queued = new Set<string>();
  /** Vereine, die unabhängig von ihrer Lage erkundet werden (Startpunkt) */
  const forced = new Set<string>();
  /** In Spielplänen gesehene Mannschaften je Verein (Ersatz, falls die Vereinsseite nicht lesbar ist) */
  const seenTeams = new Map<string, Map<string, string>>();
  let done = 0;
  let step = 'Starte…';
  const stats: DiscoveryStats = {
    at: 0,
    clubsExpanded: 0,
    clubsLocated: 0,
    clubsNotLocated: 0,
    teamsLoaded: 0,
    teamErrors: 0,
    matchesSeen: 0,
    opponentsWithoutClubId: 0,
    opponentsResolvedViaTeam: 0,
    clubsInRadius: 0,
  };
  /** Gegner-Mannschaften ohne Vereins-ID im Spielplan → Verein später über die Mannschaft ermitteln */
  const teamsWithoutClub = new Map<string, string>();

  const report = () =>
    opts.onProgress({
      done,
      queued: queue.length,
      teams: Object.values(index.clubs).reduce((n, c) => n + (c.teams?.length ?? 0), 0),
      step,
    });

  const club = (id: string, nameGuess = ''): AreaClub =>
    (index.clubs[id] ??= { id, name: nameGuess || id });

  const inRange = (c: AreaClub) => !!c.location && haversineKm(center, c.location) <= limitKm;

  const enqueue = (c: AreaClub, force = false) => {
    if (queued.has(c.id) || queued.size >= MAX_CLUBS) return;
    if (!force && !inRange(c)) return;
    if (force) forced.add(c.id);
    queued.add(c.id);
    queue.push(c.id);
  };

  /** Ist der Name nur eine ID oder leer? */
  const hasRealName = (c: AreaClub) => !!c.name && c.name !== c.id;

  /** In diesem Durchlauf schon gesucht – nie zweimal suchen, auch wenn nicht gefunden */
  const attempted = new Set<string>();

  /**
   * Verein verorten (einmal pro 30 Tage) und ggf. zur Erkundung vormerken.
   * `near`: Lage des Vereins, über dessen Spielplan dieser gefunden wurde – entscheidet bei
   * gleichnamigen Orten (sonst landet z. B. "FC Lindach" aus Unterfranken am Chiemsee).
   */
  const consider = async (id: string, nameGuess: string, force = false, near?: LatLng) => {
    const c = club(id, nameGuess);
    const needsLocation = c.location === undefined || c.location === null || !isFresh(c.locatedAt, now);
    if (needsLocation && !attempted.has(id)) {
      attempted.add(id);
      throwIfAborted(signal);
      // Name aus dem Spielplan genügt für die Ortssuche; offizieller Name nur, wenn keiner bekannt ist
      if (nameGuess && !hasRealName(c)) c.name = nameGuess;
      if (!hasRealName(c)) {
        const officialName = await timed('bfv', () => deps.fetchClubName(id, signal));
        if (officialName) c.name = officialName;
      }
      // Schnellweg: Ort aus dem Vereinsnamen im Ortsverzeichnis (sofort, ohne Anfrage).
      // Nur wenn er dort fehlt, wird im Netz gesucht.
      let place: { location: LatLng; address?: string } | null = null;
      if (hasRealName(c)) {
        const coarse = await deps.locateCoarse(c.name, near ?? center);
        place = coarse
          ? { location: coarse, address: townFromClubName(c.name) || undefined }
          : await timed('locate', () => locateClub(c.name, near));
      }
      c.location = place?.location ?? null;
      c.address = place?.address;
      c.locatedAt = Date.now();
      if (c.location) stats.clubsLocated++;
      else stats.clubsNotLocated++;
    }
    enqueue(c, force);
  };

  // ─── Zeitmessung (für "Details zur letzten Erkundung") ───────────────────
  const timing = { bfv: { n: 0, ms: 0 }, locate: { n: 0, ms: 0 } };
  async function timed<T>(kind: 'bfv' | 'locate', fn: () => Promise<T>): Promise<T> {
    const t0 = performance.now();
    try {
      return await fn();
    } finally {
      timing[kind].n++;
      timing[kind].ms += performance.now() - t0;
    }
  }

  // Eine Suche genügt: findPlace probiert selbst Ortsverzeichnis und OpenStreetMap durch
  const locateClub = (name: string, near?: LatLng) => deps.locate(`${name} Sportplatz`, near);

  /** Grob verortete Vereine der Wanderung (nicht gespeichert – nur für die Richtung) */
  const walkLoc = new Map<string, LatLng | null>();

  /**
   * Nachbar auf der Wanderung: erst kostenlos grob über den Ortsnamen verorten und nur
   * Vereine in Zielnähe genau suchen (Google). So kostet die Wanderung kaum Places-Anfragen.
   */
  const considerForWalk = async (id: string, near?: LatLng) => {
    const c = club(id);
    if (c.location !== undefined && isFresh(c.locatedAt, now)) {
      enqueue(c);
      return;
    }
    if (!hasRealName(c)) return;
    let coarse = walkLoc.get(id);
    if (coarse === undefined) {
      const found = await deps.locateCoarse(c.name, near);
      if (found === undefined) {
        await consider(id, c.name, false, near); // kein Ortsverzeichnis – genau verorten
        return;
      }
      coarse = found;
      walkLoc.set(id, coarse);
    }
    // Plausibel? Gegner spielen regional – liegt ein Gegner angeblich > 150 km vom Verein entfernt,
    // ist er vermutlich falsch verortet (gleichnamiger Ort, Name ohne Ort) und wird übergangen.
    if (coarse && near && haversineKm(near, coarse) > MAX_OPPONENT_KM) return;
    if (coarse && haversineKm(center, coarse) <= limitKm + WALK_PRECISE_MARGIN_KM) await consider(id, c.name, false, near);
  };

  /** Mannschaften eines Vereins laden und Nachbarn einsammeln. */
  const expand = async (id: string, mode: 'area' | 'walk' = 'area') => {
    const c = club(id);
    step = `Erkunde ${c.name}`;
    report();

    if (!isFresh(c.expandedAt, now) || !c.teams?.length) {
      const fromPage = await timed('bfv', () => deps.fetchClubTeamIds(id, signal));
      const known = new Map<string, string>(c.teams?.map((t) => [t.id, t.name ?? ''] as [string, string]) ?? []);
      for (const [tid, tname] of seenTeams.get(id) ?? []) if (!known.has(tid)) known.set(tid, tname);
      for (const tid of fromPage) if (!known.has(tid)) known.set(tid, '');

      const teams: AreaClub['teams'] = [];
      const neighbors = new Map<string, string>();

      const onPage = new Set(fromPage);
      await pool([...known.keys()], TEAM_CONCURRENCY, async (tid) => {
        throwIfAborted(signal);
        try {
          const { team, matches } = await timed('bfv', () => deps.fetchTeamMatches(tid, signal));
          stats.teamsLoaded++;
          stats.matchesSeen += matches.length;
          // Mannschaften, die nur aus fremden Spielplänen bekannt sind, müssen zum Verein gehören.
          // Mannschaften von der Vereinsseite (auch Spielgemeinschaften) werden immer übernommen.
          if (!onPage.has(tid) && team?.clubId && team.clubId !== id) return;
          if (team?.clubId === id && team.clubName && !hasRealName(c)) c.name = team.clubName;
          teams.push({ id: tid, name: team?.name || known.get(tid) || undefined, type: team?.typeName });
          collectNeighbors(matches, id, tid, neighbors, seenTeams, teamsWithoutClub, stats);
        } catch (err) {
          if ((err as Error).name === 'AbortError' || signal.aborted) throw err;
          stats.teamErrors++; // einzelne fehlerhafte Mannschaft überspringen (z. B. veraltete ID)
        }
      });

      // Gegner ohne Vereins-ID: Verein über die Mannschaft nachschlagen
      const pending = [...teamsWithoutClub];
      teamsWithoutClub.clear();
      await pool(pending, TEAM_CONCURRENCY, async ([teamId, teamName]) => {
        const found = await timed('bfv', () => deps.fetchClubForTeam(teamId, signal));
        if (!found || found.id === id) return;
        stats.opponentsResolvedViaTeam++;
        if (!neighbors.has(found.id)) neighbors.set(found.id, found.name || clubNameFromTeam(teamName));
        let m = seenTeams.get(found.id);
        if (!m) seenTeams.set(found.id, (m = new Map()));
        m.set(teamId, teamName);
      });

      c.teams = teams;
      c.neighbors = [...neighbors.keys()];
      c.expandedAt = Date.now();
      // Namensvorschläge der Nachbarn für das Verorten merken
      for (const [nid, nname] of neighbors) club(nid, nname);
    }

    // Nachbarn verorten und vormerken – gleichnamige Orte zugunsten der Gegend dieses Vereins
    const near = c.location ?? walkLoc.get(id) ?? undefined;
    const total = c.neighbors?.length ?? 0;
    let located = 0;
    await pool(c.neighbors ?? [], CONCURRENCY, async (nid) => {
      if (mode === 'walk') await considerForWalk(nid, near);
      else {
        const n = club(nid);
        await consider(nid, n.name === nid ? '' : n.name, false, near);
      }
      located++;
      if (total > 10 && located % 5 === 0) {
        step = `Verorte Gegner von ${c.name} (${located}/${total})`;
        report();
      }
    });

    done++;
    stats.clubsExpanded++;
    report();
    if (done % 3 === 0) opts.onCheckpoint?.(index); // Zwischenstand → Spiele erscheinen schon währenddessen
  };

  /**
   * Startverein nicht gefunden (Google kennt den Namen nicht)? Der Nutzer hat ihn als
   * "aus der Nähe" angegeben – dann den gewählten Standort annehmen, statt die Erkundung
   * scheitern zu lassen.
   */
  const assumeSeedLocation = (id: string) => {
    const c = index.clubs[id];
    if (c && !c.location) {
      c.location = { lat: center.lat, lng: center.lng };
      c.locationAssumed = true;
    }
  };

  // ─── Startpunkte ─────────────────────────────────────────────────────────
  step = 'Lade Ortsverzeichnis Bayern…';
  report();
  // Ohne Ortsverzeichnis müsste jeder Verein einzeln im Netz gesucht werden – langsamer und bei
  // gleichnamigen Orten unsicherer. Deshalb kurz darauf warten (es wird danach gespeichert).
  if (!opts.deps?.locate) stats.placeIndex = (await placeIndexWithin(30_000)) ? (getPlaceIndexKind() ?? true) : false;
  throwIfAborted(signal);
  step = 'Suche Startpunkt…';
  report();

  // Bereits bekannte Vereine im Umkreis
  for (const c of Object.values(index.clubs)) if (c.teams?.length) enqueue(c);

  if (opts.seed) {
    const { id, kind } = opts.seed;
    if (kind === 'club') {
      await consider(id, '', true);
      assumeSeedLocation(id);
    } else {
      // Mannschaft oder Liga: über einen Spielplan den Verein bestimmen
      let teamId = id;
      if (kind === 'competition') {
        const { teams } = await deps.fetchCompetitionTeams(id, signal);
        if (!teams.length) throw new DiscoveryError('Diese Liga hat keine Mannschaften.');
        teamId = teams[0].permanentId;
      }
      let res: Awaited<ReturnType<typeof fetchTeamMatchesCached>>;
      try {
        res = await deps.fetchTeamMatches(teamId, signal);
      } catch (err) {
        // ID ohne Typangabe: vielleicht doch eine Liga
        if (kind) throw err;
        const { teams } = await deps.fetchCompetitionTeams(id, signal);
        if (!teams.length) throw err;
        res = await deps.fetchTeamMatches(teams[0].permanentId, signal);
      }
      const seedClub = res.team?.clubId;
      if (seedClub) {
        await consider(seedClub, res.team?.clubName ?? '', true);
        assumeSeedLocation(seedClub);
      }
      // Gegner des Startteams ebenfalls berücksichtigen
      const neighbors = new Map<string, string>();
      collectNeighbors(res.matches, seedClub ?? '', teamId, neighbors, seenTeams, teamsWithoutClub, stats);
      await pool([...neighbors], CONCURRENCY, ([nid, nname]) => consider(nid, nname));
    }
  }

  // ─── Vereinsverzeichnis ──────────────────────────────────────────────────
  // Noch kein Verein im Umkreis bekannt: im Verzeichnis aller BFV-Vereine nachsehen, welche hier
  // liegen, und direkt bei ihnen starten – keine Wanderung von einem entfernten Startverein nötig.
  if (!opts.seed && queue.length === 0) {
    step = 'Suche Vereine in deiner Nähe…';
    report();
    const nearby = await deps.nearbyFromDirectory(center, limitKm).catch(() => null);
    if (nearby) {
      stats.directoryClubs = nearby.length;
      await pool(nearby.slice(0, 60), CONCURRENCY, async ({ id, name, teamId }) => {
        club(id, name);
        // Mannschaft merken – Ersatz, falls die Vereinsseite nicht lesbar ist
        let m = seenTeams.get(id);
        if (!m) seenTeams.set(id, (m = new Map()));
        if (!m.has(teamId)) m.set(teamId, '');
        await consider(id, name, false, center);
      });
    }
  }

  // Nichts bekannt und kein Startpunkt → eingebauten Startverein nehmen (nicht erzwungen:
  // liegt er weit weg, wandert die Erkundung unten von ihm aus in die gewählte Gegend)
  const knowsAnyClub = Object.values(index.clubs).some((c) => c.location);
  if (!opts.seed && !knowsAnyClub) {
    for (const fb of opts.fallbackSeeds ?? []) {
      throwIfAborted(signal);
      try {
        if (fb.kind === 'club') {
          await consider(fb.id, '');
        } else {
          let teamId = fb.id;
          if (fb.kind === 'competition') {
            const { teams } = await deps.fetchCompetitionTeams(fb.id, signal);
            if (!teams.length) continue;
            teamId = teams[0].permanentId;
          }
          const res = await deps.fetchTeamMatches(teamId, signal);
          if (res.team?.clubId) await consider(res.team.clubId, res.team.clubName ?? '');
        }
        if (Object.values(index.clubs).some((c) => c.location)) break;
      } catch (err) {
        if ((err as Error).name === 'AbortError' || signal.aborted) throw err;
        // veralteter Startpunkt – nächsten probieren
      }
    }
  }

  // ─── Wanderung ───────────────────────────────────────────────────────────
  // Kein Verein im Umkreis bekannt: Schritt für Schritt immer den Verein erkunden, der dem
  // gewählten Standort am nächsten liegt. Da Ligen regional sind, kommt man so von jedem
  // Verein in Bayern in wenigen Schritten in die gewünschte Gegend.
  const walked = new Set<string>();
  for (let hop = 0; queue.length === 0 && hop < MAX_WALK_HOPS; hop++) {
    throwIfAborted(signal);
    let best: { id: string; km: number } | null = null;
    for (const c of Object.values(index.clubs)) {
      if (walked.has(c.id)) continue;
      const loc = c.location ?? walkLoc.get(c.id);
      if (!loc) continue;
      const km = haversineKm(center, loc);
      if (!best || km < best.km) best = { id: c.id, km };
    }
    if (!best) break;
    walked.add(best.id);
    step = `Suche den Weg in deine Gegend – noch ca. ${Math.round(best.km)} km`;
    report();
    await expand(best.id, 'walk');
  }

  if (queue.length === 0) {
    throw new DiscoveryError(
      opts.seed
        ? 'Der Startpunkt liegt nicht im gewählten Umkreis oder konnte nicht verortet werden. Wähle einen Verein aus deiner Nähe.'
        : 'Für diese Gegend kennt die App noch keinen Verein. Gib einen Startpunkt an (bfv.de-Link eines Vereins oder einer Mannschaft aus der Nähe).',
    );
  }

  // ─── Breitensuche ────────────────────────────────────────────────────────
  // Durchgehende Arbeiter statt Gruppen: Jeder nimmt sich den nächsten Verein, sobald er frei ist.
  let active = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (;;) {
        throwIfAborted(signal);
        const id = queue.shift();
        if (id === undefined) {
          if (active === 0) return; // nichts mehr zu tun und niemand findet noch Nachbarn
          await new Promise((r) => setTimeout(r, 40));
          continue;
        }
        active++;
        try {
          await expand(id);
        } finally {
          active--;
        }
      }
    }),
  );

  stats.clubsInRadius = clubsInRadius(index, center, radiusKm).length;
  stats.at = Date.now();
  stats.durationSec = Math.round((Date.now() - startedAt) / 1000);
  stats.bfvAvgMs = timing.bfv.n ? Math.round(timing.bfv.ms / timing.bfv.n) : 0;
  stats.bfvRequests = timing.bfv.n;
  stats.locateAvgMs = timing.locate.n ? Math.round(timing.locate.ms / timing.locate.n) : 0;
  stats.locateRequests = timing.locate.n;
  // Fehler nur melden, wenn die Verortung wirklich gescheitert ist (nicht, wenn OSM eingesprungen ist)
  stats.googleError = opts.deps?.locate || stats.clubsLocated > 0 ? null : getLastGoogleError();
  stats.locator = opts.deps?.locate ? undefined : isGoogleMapsLoaded() && !isUsingOsmFallback() ? 'Google' : 'OpenStreetMap';
  index.lastRun = stats;
  console.info('[Erkundung] Ergebnis', stats);

  // Abgedeckten Kreis nur eintragen, wenn genug Vereine im Umkreis gefunden wurden und die
  // Erkundung nicht an der Sicherheitsgrenze endete. Bei zu wenigen Vereinen stimmt meist
  // etwas mit der Verortung nicht – dann beim nächsten Öffnen erneut erkunden.
  if (stats.clubsInRadius >= minClubsForCoverage(radiusKm) && queued.size < MAX_CLUBS) {
    index.covered = [
      ...index.covered.filter((a) => isFresh(a.at)),
      { lat: center.lat, lng: center.lng, radiusKm, at: Date.now() },
    ];
  }
  index.updatedAt = Date.now();
  index.algo = AREA_ALGO;
  step = 'Fertig';
  report();
  return index;
}

/**
 * Mindestzahl an Vereinen, ab der ein Umkreis als erkundet gilt. In Bayern liegen in 20 km
 * praktisch immer deutlich mehr Vereine; 2 Treffer deuten auf eine fehlgeschlagene Verortung.
 */
export function minClubsForCoverage(radiusKm: number): number {
  return radiusKm <= 5 ? 1 : radiusKm <= 10 ? 2 : radiusKm <= 20 ? 4 : 6;
}

/** Gegner-Vereine (und deren Mannschaften) aus einem Spielplan einsammeln. */
function collectNeighbors(
  matches: BfvMatch[],
  ownClubId: string,
  ownTeamId: string,
  neighbors: Map<string, string>,
  seenTeams: Map<string, Map<string, string>>,
  teamsWithoutClub: Map<string, string>,
  stats: DiscoveryStats,
) {
  const remember = (clubId: string | null | undefined, teamId: string, teamName: string) => {
    if (!teamId || teamId === ownTeamId) return;
    if (!clubId) {
      // Vereins-ID fehlt im Spielplan → später über die Mannschaft nachschlagen
      if (!teamsWithoutClub.has(teamId)) {
        teamsWithoutClub.set(teamId, teamName);
        stats.opponentsWithoutClubId++;
      }
      return;
    }
    let m = seenTeams.get(clubId);
    if (!m) seenTeams.set(clubId, (m = new Map()));
    m.set(teamId, teamName);
    if (clubId !== ownClubId && !neighbors.has(clubId)) neighbors.set(clubId, clubNameFromTeam(teamName));
  };
  for (const m of matches) {
    remember(m.homeClubId, m.homeTeamPermanentId, m.homeTeamName);
    remember(m.guestClubId, m.guestTeamPermanentId, m.guestTeamName);
  }
}
