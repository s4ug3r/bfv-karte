import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const basisCsv = Array.from({ length: 600 }, (_, i) => `48.${String(i).padStart(4, '0')}|11.0000|Ort${i}`)
  .concat(['47.9000|12.4000|Eggstätt'])
  .join('\n');

describe('loadPlaceIndex', () => {
  it('nutzt die eingebaute Grundliste, wenn die vollständige Datei fehlt (Vercel liefert dann die App aus)', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        calls.push(url);
        if (url === '/data/orte-bayern.csv') return new Response('<!doctype html><html>App</html>', { status: 200 });
        if (url === '/data/orte-bayern-basis.csv') return new Response(basisCsv, { status: 200 });
        return new Response('', { status: 503 }); // Overpass im Hintergrund nicht erreichbar
      }),
    );
    const { loadPlaceIndex, lookupPlace, getPlaceIndexKind } = await import('./placeIndex');
    const index = await loadPlaceIndex();
    expect(index).not.toBeNull();
    expect(getPlaceIndexKind()).toBe('basis');
    expect(lookupPlace(index!, 'ASV Eggstätt')).toEqual({ lat: 47.9, lng: 12.4 });
    expect(calls.slice(0, 2)).toEqual(['/data/orte-bayern.csv', '/data/orte-bayern-basis.csv']);
  });
});
