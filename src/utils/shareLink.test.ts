import { describe, expect, it } from 'vitest';
import type { Match } from '../types/match';
import { buildShareUrl, parseShareLink } from './shareLink';

const match = {
  id: 'bfv-02ABC123',
  kickoff: '2026-12-06T13:00:00.000Z',
  homeTeam: 'TSV Traunreut U19',
  awayTeam: 'SV Kirchanschöring U19',
  competition: 'U19 Grp. A',
  category: 'jugend',
  venue: { name: 'Platz TSV Traunreut', location: { lat: 47.96321, lng: 12.59123 } },
} as Match;

describe('Teilen-Links', () => {
  it('baut einen Link mit Spiel und Ort und liest ihn wieder', () => {
    const url = buildShareUrl(match, 'https://bfv-karte.vercel.app/');
    expect(url).toBe('https://bfv-karte.vercel.app/?spiel=bfv-02ABC123&lat=47.9632&lng=12.5912&ort=Traunreut');
    const parsed = parseShareLink(new URL(url).search);
    expect(parsed).toEqual({
      matchId: 'bfv-02ABC123',
      location: { lat: 47.9632, lng: 12.5912, label: 'Traunreut', source: 'search' },
    });
  });

  it('ignoriert kaputte oder fremde Werte', () => {
    expect(parseShareLink('')).toBeNull();
    expect(parseShareLink('?spiel=<script>&lat=abc')).toBeNull();
    expect(parseShareLink('?lat=10&lng=200')).toBeNull();
    expect(parseShareLink('?spiel=bfv-1')).toEqual({ matchId: 'bfv-1', location: undefined });
  });
});
