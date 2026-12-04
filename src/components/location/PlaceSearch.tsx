/**
 * Standortsuche über OpenStreetMap (kostenlos, ohne Schlüssel): Vorschläge beim Tippen über
 * Photon, Enter sucht direkt (eingebautes Ortsverzeichnis Bayern, sonst Photon/Nominatim).
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { photonSuggest, searchTownFree, type PlaceSuggestion } from '../../services/osm';
import type { SelectedLocation } from '../../types/filters';
import { IconPin, IconSearch, Spinner, inputClass } from '../ui';

interface Props {
  onSelect: (location: SelectedLocation) => void;
  /** Eingabefeld sofort fokussieren (nicht auf dem Startbildschirm – die Handytastatur würde alles verdecken) */
  autoFocus?: boolean;
}

export function PlaceSearch({ onSelect, autoFocus = true }: Props) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  // Vorschläge beim Tippen – kurz warten, damit nicht jeder Buchstabe eine Anfrage auslöst
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const t = window.setTimeout(async () => {
      try {
        setSuggestions(await photonSuggest(q, controller.signal));
      } catch {
        /* Vorschläge sind optional – Enter funktioniert trotzdem */
      }
    }, 300);
    return () => {
      window.clearTimeout(t);
      controller.abort();
    };
  }, [query]);

  const choose = (s: PlaceSuggestion) => {
    onSelect({ lat: s.location.lat, lng: s.location.lng, label: s.detail ? `${s.label}, ${s.detail}` : s.label, source: 'search' });
    setQuery('');
    setSuggestions([]);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (suggestions[0]) return choose(suggestions[0]);
    setSearching(true);
    try {
      const hit = await searchTownFree(query);
      if (!hit) {
        setError('Ort nicht gefunden. Versuch es mit dem Ortsnamen oder einer bayerischen Postleitzahl.');
        return;
      }
      onSelect({ lat: hit.location.lat, lng: hit.location.lng, label: hit.label, source: 'search' });
    } catch {
      setError('Die Ortssuche ist gerade nicht erreichbar. Bitte später erneut versuchen.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <form onSubmit={submit} role="search">
      <div className="relative">
        <IconSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          ref={inputRef}
          type="search"
          className={`${inputClass} pl-9 pr-9`}
          placeholder="Ort, PLZ oder Adresse"
          aria-label="Standort suchen"
          aria-autocomplete="list"
          aria-controls="place-suggestions"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          enterKeyHint="search"
          autoComplete="off"
        />
        {searching && <Spinner className="absolute right-3 top-1/2 -translate-y-1/2 text-accent" />}
      </div>

      {suggestions.length > 0 && (
        <ul id="place-suggestions" className="mt-1.5 overflow-hidden rounded-xl bg-surface ring-1 ring-slate-200" aria-label="Vorschläge">
          {suggestions.map((s) => (
            <li key={`${s.label}|${s.detail}|${s.location.lat}`} className="border-b border-slate-100 last:border-0">
              <button
                type="button"
                onClick={() => choose(s)}
                className="flex min-h-11 w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-slate-50"
              >
                <IconPin width={16} height={16} className="shrink-0 text-slate-400" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-800">{s.label}</span>
                  {s.detail && <span className="block truncate text-xs text-slate-500">{s.detail}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
    </form>
  );
}
