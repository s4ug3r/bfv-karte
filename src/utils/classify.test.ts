import { describe, expect, it } from 'vitest';
import type { Match } from '../types/match';
import { classifyCategory, extractAgeClass, isIndoorMatch, matchesClassFilter } from './classify';

describe('classifyCategory', () => {
  it.each([
    ['Kreisliga 1', 'TSV Dachau', 'SC Karlsfeld', 'herren'],
    ['A-Klasse 4 (Reserve)', 'TSV Dachau II', 'SV X II', 'herren'],
    ['U17 Kreisliga 2', 'TSV Dachau U17', 'SV X U17', 'jugend'],
    ['C-Junioren Kreisklasse', 'TSV Dachau', 'SV X', 'jugend'],
    ['Frauen Bezirksoberliga', 'TSV Dachau', 'SV X', 'frauen'],
    ['Kreisliga', 'TSV Dachau', 'SV X', 'herren'],
    ['Kreisliga Frauen', 'TSV Dachau', 'SV X', 'frauen'],
    ['Damen Kreisklasse', 'FC Y', 'SV X', 'frauen'],
    ['C-Juniorinnen Kreisliga', 'TSV Dachau', 'SV X', 'jugend'],
    ['Freundschaftsspiel', 'TSV Dachau', 'SV X', 'unbekannt'],
  ])('%s → %s', (competition, home, away, expected) => {
    expect(classifyCategory(competition, home, away)).toBe(expected);
  });
});

describe('extractAgeClass', () => {
  it('liest U-Klassen und Buchstaben-Junioren', () => {
    expect(extractAgeClass('U15 Kreisliga')).toBe('U15');
    expect(extractAgeClass('B-Junioren Bezirksoberliga')).toBe('U17');
    expect(extractAgeClass('Kreisliga 1')).toBeUndefined();
  });
});

describe('matchesClassFilter', () => {
  const m = { competition: 'U15 Kreisliga 1', ageClass: 'U15' } as Match;
  it('filtert nach Altersklasse und Liga', () => {
    expect(matchesClassFilter(m, 'age:U15')).toBe(true);
    expect(matchesClassFilter(m, 'age:U17')).toBe(false);
    expect(matchesClassFilter(m, 'league:Kreisliga')).toBe(true);
    expect(matchesClassFilter(m, 'league:Kreisklasse')).toBe(false);
    expect(matchesClassFilter(m, '')).toBe(true);
  });
});

describe('isIndoorMatch', () => {
  const dez = '2026-12-06T13:00:00.000Z';
  const mai = '2026-05-09T13:00:00.000Z';
  it('erkennt Halle, Futsal und Hallen-Kreismeisterschaft', () => {
    expect(isIndoorMatch(mai, 'Hallen-Kreismeisterschaft U13')).toBe(true);
    expect(isIndoorMatch(mai, 'Futsal-Bezirksliga')).toBe(true);
    expect(isIndoorMatch(mai, 'HKM Herren Vorrunde')).toBe(true);
  });
  it('wertet Turniergruppen im Winter als Halle, im Sommer nicht', () => {
    expect(isIndoorMatch(dez, 'U19 Grp. A_06.12_Waigolshausen')).toBe(true);
    expect(isIndoorMatch(dez, 'Jugendturnier E-Junioren')).toBe(true);
    expect(isIndoorMatch(mai, 'Jugendturnier E-Junioren')).toBe(false);
  });
  it('lässt normale Ligaspiele aus', () => {
    expect(isIndoorMatch(dez, 'Kreisliga 1', 'Meisterschaft')).toBe(false);
    expect(isIndoorMatch(dez, 'U15 Kreisklasse Gruppe 3')).toBe(false);
  });
});
