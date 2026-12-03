/**
 * Hallenturniere bündeln: Spiele derselben Turniergruppe am selben Tag erscheinen als eine Karte
 * (aufklappbar) statt als 10–20 einzelne Einträge.
 */
import type { MatchWithDistance } from '../types/match';
import { toBerlinDateKey } from './date';

export type ListItem =
  | { kind: 'match'; match: MatchWithDistance }
  | { kind: 'tournament'; key: string; matches: MatchWithDistance[] };

/** Ab so vielen Spielen wird gebündelt (weniger sind übersichtlich genug). */
export const MIN_TOURNAMENT_SIZE = 3;

const tournamentKey = (m: MatchWithDistance) =>
  `${m.bfv?.compoundId || m.competition}|${toBerlinDateKey(new Date(m.kickoff))}`;

/**
 * Wandelt eine (nach Anstoß sortierte) Liste in Einträge um. Ein Turnier steht an der Stelle
 * seines ersten Spiels; die Reihenfolge bleibt sonst unverändert.
 */
export function groupTournaments(matches: MatchWithDistance[], minSize = MIN_TOURNAMENT_SIZE): ListItem[] {
  const groups = new Map<string, MatchWithDistance[]>();
  for (const m of matches) {
    if (!m.indoor || !m.competition) continue;
    const key = tournamentKey(m);
    const list = groups.get(key);
    if (list) list.push(m);
    else groups.set(key, [m]);
  }
  const out: ListItem[] = [];
  const placed = new Set<string>();
  for (const m of matches) {
    const key = m.indoor && m.competition ? tournamentKey(m) : '';
    const group = key ? groups.get(key) : undefined;
    if (group && group.length >= minSize) {
      if (!placed.has(key)) {
        placed.add(key);
        out.push({ kind: 'tournament', key, matches: group });
      }
    } else {
      out.push({ kind: 'match', match: m });
    }
  }
  return out;
}

/**
 * Lesbarer Turniername: "U19 Grp. A_06.12_Waigolshausen" → { title: "U19 Gruppe A", place: "Waigolshausen" }.
 * Datumsteile werden weggelassen (das Datum steht schon in der Tagesüberschrift).
 */
export function prettyTournament(competition: string): { title: string; place?: string } {
  const parts = competition
    .split('_')
    .map((p) => p.trim())
    .filter((p) => p && !/^\d{1,2}\.\d{1,2}\.?(\d{2,4})?$/.test(p));
  const title = (parts[0] ?? competition).replace(/\bGrp\.?\s*/i, 'Gruppe ').replace(/\s{2,}/g, ' ').trim();
  const place = parts.length > 1 ? parts[parts.length - 1] : undefined;
  return { title, place: place && place !== title ? place : undefined };
}

/** Wettbewerb für die Anzeige: Turniergruppen lesbar ("U19 Gruppe A · Waigolshausen"), sonst unverändert. */
export function displayCompetition(m: { competition: string; indoor?: boolean }): string {
  if (!m.indoor || !m.competition.includes('_')) return m.competition;
  const { title, place } = prettyTournament(m.competition);
  return place ? `${title} · ${place}` : title;
}
