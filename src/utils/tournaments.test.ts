import { describe, expect, it } from 'vitest';
import type { MatchWithDistance } from '../types/match';
import { displayCompetition, groupTournaments, prettyTournament } from './tournaments';

const m = (id: string, time: string, competition: string, indoor = true): MatchWithDistance =>
  ({
    id,
    kickoff: `2026-12-06T${time}:00.000Z`,
    homeTeam: `Heim ${id}`,
    awayTeam: `Gast ${id}`,
    competition,
    category: 'jugend',
    indoor,
    venue: { name: 'Halle' },
    distanceKm: 3,
  }) as MatchWithDistance;

describe('groupTournaments', () => {
  it('bündelt Hallenspiele derselben Gruppe ab 3 Spielen an der Stelle des ersten Spiels', () => {
    const list = [
      m('1', '09:00', 'U19 Grp. A_06.12_Ort'),
      m('2', '09:30', 'Kreisliga 1', false),
      m('3', '10:00', 'U19 Grp. A_06.12_Ort'),
      m('4', '11:00', 'U19 Grp. A_06.12_Ort'),
      m('5', '12:00', 'U13 Grp. B_06.12_Ort'),
      m('6', '13:00', 'U13 Grp. B_06.12_Ort'),
    ];
    const items = groupTournaments(list);
    expect(items.map((i) => (i.kind === 'match' ? i.match.id : `T:${i.matches.map((x) => x.id).join(',')}`))).toEqual([
      'T:1,3,4',
      '2',
      '5', // nur 2 Spiele → einzeln
      '6',
    ]);
  });

  it('lässt Feldspiele immer einzeln', () => {
    const list = ['1', '2', '3'].map((id) => m(id, '10:00', 'Kreisliga 1', false));
    expect(groupTournaments(list).every((i) => i.kind === 'match')).toBe(true);
  });
});

describe('prettyTournament', () => {
  it('macht BFV-Gruppennamen lesbar', () => {
    expect(prettyTournament('U19 Grp. A_06.12_Waigolshausen')).toEqual({ title: 'U19 Gruppe A', place: 'Waigolshausen' });
    expect(prettyTournament('Hallen-Kreismeisterschaft U13')).toEqual({ title: 'Hallen-Kreismeisterschaft U13', place: undefined });
  });
});

describe('displayCompetition', () => {
  it('zeigt Turniergruppen lesbar, alles andere unverändert', () => {
    expect(displayCompetition({ competition: 'U19 Grp. A_06.12_Waigolshausen', indoor: true })).toBe('U19 Gruppe A · Waigolshausen');
    expect(displayCompetition({ competition: 'Kreisliga 1' })).toBe('Kreisliga 1');
  });
});
