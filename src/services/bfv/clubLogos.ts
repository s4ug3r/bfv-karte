/**
 * Vereinswappen mit Zwischenspeicher (30 Tage, auch "kein Wappen" wird gemerkt) und wenigen
 * parallelen Abfragen – Wappen werden nur für sichtbare Spiele geladen.
 */
import { readJson, writeJson } from '../../utils/storage';
import { fetchClubLogo } from './bfvClient';

const KEY = 'bfv.logos.v1';
const TTL = 30 * 24 * 60 * 60 * 1000;
const PARALLEL = 4;

type Store = Record<string, [string, number]>; // clubId → [url oder '', Zeitpunkt]
let store: Store | null = null;
const getStore = (): Store => (store ??= readJson<Store>(KEY, {}));
let saveTimer: ReturnType<typeof setTimeout> | undefined;
const save = () => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => writeJson(KEY, getStore()), 500);
};

/** Bereits bekanntes Wappen sofort (ohne Anfrage): url, '' = keins, undefined = unbekannt */
export function cachedClubLogo(clubId: string): string | undefined {
  const hit = getStore()[clubId];
  return hit && Date.now() - hit[1] < TTL ? hit[0] : undefined;
}

const inflight = new Map<string, Promise<string>>();
let active = 0;
const waiting: (() => void)[] = [];

export function loadClubLogo(clubId: string): Promise<string> {
  const known = cachedClubLogo(clubId);
  if (known !== undefined) return Promise.resolve(known);
  const running = inflight.get(clubId);
  if (running) return running;
  const p = (async () => {
    if (active >= PARALLEL) await new Promise<void>((r) => waiting.push(r));
    active++;
    try {
      const url = (await fetchClubLogo(clubId)) ?? '';
      getStore()[clubId] = [url, Date.now()];
      save();
      return url;
    } finally {
      active--;
      waiting.shift()?.();
      inflight.delete(clubId);
    }
  })();
  inflight.set(clubId, p);
  return p;
}
