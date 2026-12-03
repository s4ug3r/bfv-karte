#!/usr/bin/env node
/**
 * Erstellt ein Verzeichnis aller BFV-Vereine (ID, Name, eine Mannschaft) als
 * public/data/vereine-bayern.json – damit die App beim ersten Start direkt die Vereine in der
 * Nähe des Nutzers findet, statt sich von einem entfernten Startverein durchzuhangeln.
 *
 * Vorgehen: Breitensuche über Spielpläne. Jeder Spielplan einer Mannschaft nennt ihre Gegner
 * samt Vereins-ID; pro neu entdecktem Verein wird genau EIN Spielplan geladen. So sind es etwa so
 * viele Anfragen wie es Vereine gibt (einige Tausend), mit wenigen parallelen Anfragen.
 *
 * Läuft vor dem Build (npm run build). Ergebnis wird 7 Tage im Build-Cache (node_modules/.cache)
 * gehalten, um den BFV zu schonen. Scheitert der Abruf, läuft der Build trotzdem weiter – die App
 * nutzt dann ihre bisherige Erkundung.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const API = process.env.BFV_API_URL || 'https://widget-prod.bfv.de/api/service/widget/v1';
const OUT = new URL('../public/data/vereine-bayern.json', import.meta.url);
const CACHE = new URL('../node_modules/.cache/bfv-karte/vereine-bayern.json', import.meta.url);
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** Startmannschaft (aus der Doku der bfv-api-Bibliothek) und optional eigener Startpunkt. */
const SEEDS = ['016PD5QT70000000VV0AG811VTE5EA5R', ...(process.env.VITE_BFV_SEED_TEAM ? [process.env.VITE_BFV_SEED_TEAM] : [])];
const PARALLEL = 4; // schont den BFV: wenige parallele Anfragen
const MAX_REQUESTS = 9000;
const MAX_MS = 9 * 60 * 1000;
const MIN_CLUBS = 500;

const force = process.argv.includes('--force');

function fresh(url) {
  return existsSync(url) && Date.now() - statSync(url).mtimeMs < MAX_AGE_MS;
}

if (!force && fresh(CACHE)) {
  mkdirSync(new URL('.', OUT), { recursive: true });
  copyFileSync(CACHE, OUT);
  console.log('[Vereine] Verzeichnis aus dem Build-Cache übernommen.');
  process.exit(0);
}

/** "TSV 1865 Dachau II" → "TSV 1865 Dachau" (wie clubNameFromTeam in der App) */
function clubNameFromTeam(teamName) {
  return teamName
    .replace(/\(sg\)\s*/i, '')
    .replace(/^sg\s+/i, '')
    .split('/')[0]
    .replace(/\b(U\s?\d{1,2}|[A-G]-?Junior(?:en|innen)|Junior(?:en|innen)|Frauen|Damen|Mädchen|Herren|AH|Ü\s?\d{2}|Reserve)\b/gi, '')
    .replace(/\s+(I{1,4}|[2-9])\s*$/i, '')
    .replace(/\s+e\.\s?V\.?\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

async function teamMatches(teamId) {
  const res = await fetch(`${API}/team/${encodeURIComponent(teamId)}/matches`, {
    headers: { Accept: 'application/json', 'User-Agent': 'bfv-spiele-in-der-naehe (Vereinsverzeichnis, 1x pro Woche)' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return json?.data ?? {};
}

/** clubId → [name, teamId] */
const clubs = new Map();
const queue = [...SEEDS];
const queuedTeams = new Set(SEEDS);
let requests = 0;
let errors = 0;
const started = Date.now();

function note(clubId, teamName, teamId) {
  if (!clubId || !teamId || clubs.has(clubId)) return;
  const name = clubNameFromTeam(teamName || '') || teamName;
  if (!name) return;
  clubs.set(clubId, [name, teamId]);
  if (!queuedTeams.has(teamId)) {
    queuedTeams.add(teamId);
    queue.push(teamId);
  }
}

let active = 0;
const timeUp = () => requests >= MAX_REQUESTS || Date.now() - started >= MAX_MS;

/** Durchgehende Arbeiter: Wer nichts zu tun hat, wartet, solange andere noch Neues finden. */
async function worker() {
  for (;;) {
    if (timeUp()) return;
    const teamId = queue.shift();
    if (teamId === undefined) {
      if (active === 0) return;
      await new Promise((r) => setTimeout(r, 50));
      continue;
    }
    active++;
    requests++;
    try {
      const { team, matches } = await teamMatches(teamId);
      // offizieller Vereinsname ist besser als der aus dem Mannschaftsnamen abgeleitete
      if (team?.clubId && team?.clubName) clubs.set(team.clubId, [team.clubName, clubs.get(team.clubId)?.[1] ?? teamId]);
      for (const m of matches ?? []) {
        note(m.homeClubId, m.homeTeamName, m.homeTeamPermanentId);
        note(m.guestClubId, m.guestTeamName, m.guestTeamPermanentId);
      }
    } catch (err) {
      errors++;
      if (errors > 50 && clubs.size < 10) throw new Error(`BFV nicht erreichbar (${err.message})`);
    } finally {
      active--;
    }
    if (requests % 500 === 0) console.log(`[Vereine] ${requests} Anfragen, ${clubs.size} Vereine …`);
  }
}

try {
  console.log('[Vereine] Erstelle Vereinsverzeichnis über die BFV-Schnittstelle …');
  await Promise.all(Array.from({ length: PARALLEL }, () => worker()));
  if (clubs.size < MIN_CLUBS) throw new Error(`nur ${clubs.size} Vereine gefunden`);
  const data = [...clubs].map(([id, [name, teamId]]) => [id, name, teamId]).sort((a, b) => a[1].localeCompare(b[1], 'de'));
  mkdirSync(new URL('.', OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(data));
  mkdirSync(new URL('.', CACHE), { recursive: true });
  writeFileSync(CACHE, JSON.stringify(data));
  console.log(
    `[Vereine] ${data.length} Vereine gespeichert (${requests} Anfragen, ${errors} Fehler, ${Math.round((Date.now() - started) / 1000)} s).`,
  );
} catch (err) {
  console.warn('[Vereine] Kein Verzeichnis erstellt:', err.message);
  // Älteres Verzeichnis aus dem Cache ist besser als keins
  if (existsSync(CACHE)) {
    try {
      JSON.parse(readFileSync(CACHE, 'utf8'));
      mkdirSync(new URL('.', OUT), { recursive: true });
      copyFileSync(CACHE, OUT);
      console.warn('[Vereine] Nutze älteres Verzeichnis aus dem Build-Cache.');
    } catch {
      /* unbrauchbar */
    }
  }
}
process.exit(0); // Build nie deswegen abbrechen
