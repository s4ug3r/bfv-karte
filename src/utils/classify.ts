/**
 * Heuristische Einordnung von Spielen in Herren / Frauen / Jugend sowie Altersklasse und Ligastufe.
 * Wird genutzt, wenn eine Datenquelle die Kategorie nicht explizit mitliefert.
 */
import type { Match, MatchCategory } from '../types/match';

/** Buchstaben-Junioren des DFB → Altersklasse. */
const JUNIOR_LETTER_TO_AGE: Record<string, string> = {
  A: 'U19',
  B: 'U17',
  C: 'U15',
  D: 'U13',
  E: 'U11',
  F: 'U9',
  G: 'U7',
};

const YOUTH_RE = /\bU\s?-?\s?(?:[7-9]|1\d)\b|junior|jugend|bambini|kinder|nachwuchs|\bjgd\b/i;
const WOMEN_RE = /frauen|damen|mädchen|maedchen/i;
const MEN_RE =
  /herren|männer|maenner|senioren|\bü\s?\d{2}\b|\bah\b|bayernliga|landesliga|bezirksliga|kreisliga|kreisklasse|\b[a-c]-klasse\b|regionalliga|reserve/i;

/** Ermittelt die Altersklasse (U7–U19) aus Wettbewerb oder Teamnamen. */
export function extractAgeClass(...texts: (string | undefined)[]): string | undefined {
  const text = texts.filter(Boolean).join(' ');
  const u = /\bU\s?-?\s?(\d{1,2})\b/i.exec(text);
  if (u) {
    const n = Number(u[1]);
    if (n >= 6 && n <= 21) return `U${n}`;
  }
  const letter = /\b([A-G])[- ]?(?:junior|jun\.|jgd)/i.exec(text);
  if (letter) return JUNIOR_LETTER_TO_AGE[letter[1].toUpperCase()];
  return undefined;
}

/**
 * Ordnet ein Spiel einer Kategorie zu.
 * Reihenfolge: Jugend-Merkmale zuerst (auch "U17 Kreisliga" und Juniorinnen sind Jugend),
 * dann Frauen (vor den Herren-Ligen, da Frauenligen gleich heißen: "Frauen Kreisliga"),
 * dann Herren-Ligen.
 */
export function classifyCategory(
  competition: string,
  homeTeam = '',
  awayTeam = '',
  ageClass?: string,
): MatchCategory {
  const text = [competition, homeTeam, awayTeam, ageClass].filter(Boolean).join(' ');
  if (ageClass || YOUTH_RE.test(text)) return 'jugend';
  if (WOMEN_RE.test(text)) return 'frauen';
  if (MEN_RE.test(text)) return 'herren';
  return 'unbekannt';
}

const INDOOR_RE = /hall|futsal|indoor|\bhkm\b|hallenkreis/i;
/** Turniergruppen wie "U19 Grp. A_06.12_Waigolshausen" oder "Turnier …" */
const TOURNAMENT_RE = /turnier|\bgr(?:p|uppe)\.?\s*[a-z0-9]\b.*_\d{1,2}\.\d{1,2}\.?_|_\d{1,2}\.\d{1,2}\.?_/i;

/**
 * Hallenspiel/-turnier? Eindeutig bei "Halle", "Futsal", "HKM". Turniergruppen ("Grp. A_06.12_Ort",
 * "Turnier") gelten im Winter (November–Februar) als Halle – dann gibt es kaum Feldturniere.
 */
export function isIndoorMatch(kickoffIso: string, ...texts: (string | undefined)[]): boolean {
  const text = texts.filter(Boolean).join(' ');
  if (INDOOR_RE.test(text)) return true;
  if (!TOURNAMENT_RE.test(text)) return false;
  const month = new Date(kickoffIso).getUTCMonth() + 1;
  return month >= 11 || month <= 2;
}

/** Ligastufen für den optionalen Filter (von oben nach unten). */
export const LEAGUE_LEVELS = [
  'Bayernliga',
  'Landesliga',
  'Bezirksliga',
  'Kreisliga',
  'Kreisklasse',
  'A-Klasse',
  'B-Klasse',
] as const;

/** Standard-Altersklassen für den Filter. */
export const AGE_CLASSES = ['U7', 'U9', 'U11', 'U13', 'U15', 'U17', 'U19'] as const;

/** Prüft einen Altersklasse/Liga-Filterwert ("age:U15", "league:Kreisliga") gegen ein Spiel. */
export function matchesClassFilter(match: Match, filter: string): boolean {
  if (!filter) return true;
  const [kind, value] = filter.split(':');
  if (kind === 'age') return match.ageClass === value;
  if (kind === 'league') {
    const escaped = value.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
    return new RegExp(`(^|[^a-zäöüß])${escaped}($|[^a-zäöüß])`, 'i').test(match.competition);
  }
  return true;
}

export const CATEGORY_LABEL: Record<MatchCategory, string> = {
  herren: 'Herren',
  frauen: 'Frauen',
  jugend: 'Jugend',
  unbekannt: 'Sonstige',
};

/** Markerfarben: Blau = Herren, Violett = Frauen, Grün = Jugend, Grau = unklar. */
export const CATEGORY_COLOR: Record<MatchCategory, string> = {
  herren: '#2563eb',
  frauen: '#c026d3',
  jugend: '#16a34a',
  unbekannt: '#6b7280',
};
