import { afterEach, describe, expect, it, vi } from 'vitest';
import { photonSearch, townFromClubName } from './osm';

describe('townFromClubName', () => {
  it.each([
    ['ASV Eggstätt Sportplatz', 'Eggstätt'],
    ['TSV 1865 Dachau e.V.', 'Dachau'],
    ['SV Rot-Weiß Unterhaching', 'Unterhaching'],
    ['1. FC Garmisch-Partenkirchen', 'Garmisch-Partenkirchen'],
    ['SpVgg Markt Indersdorf', 'Markt Indersdorf'],
    ['DJK Eintracht Landshut', 'Landshut'],
  ])('%s → %s', (club, town) => {
    expect(townFromClubName(club)).toBe(town);
  });
});

describe('photonSearch', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('nimmt bei gleichnamigen Orten den Treffer nahe dem Hinweis', async () => {
    const features = [
      { geometry: { coordinates: [10.3, 49.95] }, properties: { name: 'Lindach', countrycode: 'DE' } }, // Unterfranken
      { geometry: { coordinates: [12.45, 47.95] }, properties: { name: 'Lindach', countrycode: 'DE' } }, // Chiemgau
    ];
    const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify({ features }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const nearSchweinfurt = await photonSearch('Lindach', { lat: 50.05, lng: 10.23 });
    const nearChiemsee = await photonSearch('Lindach', { lat: 47.87, lng: 12.35 });
    expect(nearSchweinfurt?.location).toEqual({ lat: 49.95, lng: 10.3 });
    expect(nearChiemsee?.location).toEqual({ lat: 47.95, lng: 12.45 });
    // mehrere Treffer anfordern, bewährte Anfrageform (ohne lat/lon)
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('limit=8');
    expect(String(fetchMock.mock.calls[0]?.[0])).not.toContain('lat=');
  });
});
