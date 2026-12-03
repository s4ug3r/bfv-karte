import { describe, expect, it } from 'vitest';
import { parsePlacesCsv } from '../placeIndex';
import { clubsNearFromDirectory, type DirectoryEntry } from './clubDirectory';

const places = parsePlacesCsv(
  ['47.9000|12.4000|Eggstätt', '47.9500|12.4500|Lindach', '49.9500|10.3000|Lindach', '48.0200|12.5600|Traunreut', '50.0500|10.2300|Schweinfurt'].join('\n'),
);
const entries: DirectoryEntry[] = [
  ['E1', 'ASV Eggstätt', 'TE1'],
  ['T1', 'SV 1946 Traunreut e.V.', 'TT1'],
  ['S1', 'FT Schweinfurt', 'TS1'],
  ['L1', 'FC Lindach', 'TL1'],
  ['X1', 'SG Irgendwo', 'TX1'],
];

describe('clubsNearFromDirectory', () => {
  it('findet die Vereine im Umkreis, nächste zuerst', () => {
    const near = clubsNearFromDirectory(entries, places, { lat: 47.9, lng: 12.4 }, 23);
    expect(near.map((c) => c.id)).toEqual(['E1', 'L1', 'T1']);
    expect(near[0]).toMatchObject({ name: 'ASV Eggstätt', teamId: 'TE1' });
  });

  it('lässt weit entfernte und unbekannte Orte weg', () => {
    const near = clubsNearFromDirectory(entries, places, { lat: 50.05, lng: 10.23 }, 23);
    expect(near.map((c) => c.id)).toEqual(['S1', 'L1']);
  });
});
