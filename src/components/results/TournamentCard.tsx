import { useEffect, useState } from 'react';
import type { MatchWithDistance } from '../../types/match';
import { CATEGORY_COLOR, CATEGORY_LABEL } from '../../utils/classify';
import { formatTime, matchState } from '../../utils/date';
import { formatDistance } from '../../utils/distance';
import { prettyTournament } from '../../utils/tournaments';
import { IndoorBadge } from '../ui';

interface Props {
  matches: MatchWithDistance[];
  activeId: string | null;
  onOpen: (id: string) => void;
}

/** Ein Hallenturnier als eine Karte – aufgeklappt mit dem Spielplan des Tages. */
export function TournamentCard({ matches, activeId, onOpen }: Props) {
  const first = matches[0];
  const last = matches[matches.length - 1];
  const containsActive = matches.some((m) => m.id === activeId);
  const [open, setOpen] = useState(containsActive);
  useEffect(() => {
    if (containsActive) setOpen(true); // z. B. aus "Als Nächstes" oder von der Karte angesprungen
  }, [containsActive]);

  const { title, place } = prettyTournament(first.competition);
  const color = CATEGORY_COLOR[first.category];
  const teams = new Set(matches.flatMap((m) => [m.homeTeam, m.awayTeam])).size;
  const played = matches.filter((m) => m.score).length;
  const distance = Math.min(...matches.map((m) => m.distanceKm));
  const panelId = `turnier-${first.id}`;

  return (
    <article
      className={`animate-fade-up relative overflow-hidden rounded-2xl bg-surface shadow-sm shadow-bfv-950/5 ring-1 ${
        containsActive ? 'ring-2 ring-raute' : 'ring-slate-200'
      }`}
    >
      <span className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: color }} aria-hidden />
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-stretch text-left"
      >
        <span className="flex w-[4.25rem] shrink-0 flex-col items-center justify-center gap-0.5 border-r border-slate-100 py-3 sm:w-[4.75rem]">
          <span className="font-display text-[20px] font-semibold leading-none tabular-nums text-ink">{formatTime(first.kickoff)}</span>
          <span className="text-[10px] font-medium text-slate-500">bis {formatTime(last.kickoff)}</span>
        </span>
        <span className="min-w-0 flex-1 py-2.5 pl-3 pr-2">
          <span className="flex items-center gap-2 text-[11px] text-slate-500">
            <span className="shrink-0 font-semibold" style={{ color }}>
              {CATEGORY_LABEL[first.category]}
              {first.ageClass ? ` ${first.ageClass}` : ''}
            </span>
            <IndoorBadge />
            <span className="ml-auto shrink-0 font-semibold tabular-nums text-slate-700">{formatDistance(distance)}</span>
          </span>
          <span className="mt-1 block truncate font-display text-[17px] font-semibold leading-snug text-slate-900 sm:text-[18px]">
            {title.toLowerCase().includes('turnier') ? title : `Turnier ${title}`}
          </span>
          <span className="block truncate text-xs text-slate-500">
            {place ? `${place} · ` : ''}
            {matches.length} Spiele · {teams} Mannschaften
            {played > 0 && ` · ${played} gespielt`}
          </span>
        </span>
        <span className={`flex items-center pr-2 text-slate-400 transition ${open ? 'rotate-90' : ''}`} aria-hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </span>
      </button>

      {open && (
        <ul id={panelId} className="divide-y divide-slate-100 border-t border-slate-100 bg-slate-50/60">
          {matches.map((m) => {
            const state = matchState(m);
            return (
              <li key={m.id} id={`match-${m.id}`} className="scroll-mt-28">
                <button
                  type="button"
                  onClick={() => onOpen(m.id)}
                  className={`flex w-full items-center gap-3 py-2 pl-4 pr-3 text-left text-sm hover:bg-surface ${
                    m.id === activeId ? 'bg-surface' : ''
                  }`}
                  aria-label={`Details: ${m.homeTeam} gegen ${m.awayTeam}, ${formatTime(m.kickoff)} Uhr`}
                >
                  <span className="w-11 shrink-0 text-xs font-semibold tabular-nums text-slate-500">{formatTime(m.kickoff)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-slate-800">{m.homeTeam}</span>
                    <span className="block truncate text-slate-500">{m.awayTeam}</span>
                  </span>
                  {state === 'finished' && m.score ? (
                    <span className="shrink-0 rounded-lg bg-slate-800 px-2 py-0.5 font-display text-base font-bold tabular-nums text-onbrand">
                      {m.score.home}:{m.score.away}
                    </span>
                  ) : state === 'running' ? (
                    <span className="shrink-0 rounded-full bg-green-500 px-1.5 text-[10px] font-bold uppercase text-onbrand">läuft</span>
                  ) : state === 'pending' ? (
                    <span className="shrink-0 text-[10px] font-semibold text-slate-400">Ergebnis folgt</span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}
