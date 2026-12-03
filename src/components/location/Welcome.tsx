/**
 * Erster Start in zwei Schritten:
 *   1. Ort wählen (Suche oder GPS) – es gibt keinen vorgegebenen Ort.
 *   2. Den bfv.de-Link eines Vereins aus der Nähe einfügen. Damit startet die Umgebungssuche direkt
 *      am richtigen Ort und ist zuverlässig und schnell. Wer keinen Link hat, kann überspringen –
 *      dann sucht die App über das Vereinsverzeichnis.
 */
import { useState, type FormEvent } from 'react';
import { useGeolocation } from '../../hooks/useGeolocation';
import { parseSourceInput, type ParsedSourceInput } from '../../services/bfv/sources';
import type { SelectedLocation } from '../../types/filters';
import { writeJson } from '../../utils/storage';
import { Header } from '../layout/Header';
import { IconExternal, IconLocate, IconMap, IconPin, IconSearch, IconStar, IconX, Spinner, inputClass } from '../ui';
import { GeolocationDialog } from './GeolocationDialog';
import { PlaceSearch } from './PlaceSearch';

interface Props {
  /** `seed`: Startverein aus Schritt 2 (fehlt, wenn übersprungen) */
  onDone: (location: SelectedLocation, seed?: ParsedSourceInput) => void;
}

/** Ort aus "Traunreut, 83301" bzw. "Mein Standort" für die Vereinssuche */
const townForSearch = (l: SelectedLocation) => (l.source === 'geolocation' ? '' : l.label.split(',')[0].trim());

export function Welcome({ onDone }: Props) {
  const geo = useGeolocation();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [place, setPlace] = useState<SelectedLocation | null>(null);

  const locateMe = async () => {
    setDialogOpen(false);
    const pos = await geo.locate();
    if (pos) setPlace({ ...pos, label: 'Mein Standort', source: 'geolocation' });
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main className="flex flex-1 items-start justify-center px-4 pb-10 pt-6 sm:items-center sm:pt-10">
        <div className="w-full max-w-md">
          <Steps step={place ? 2 : 1} />

          {!place ? (
            <>
              <div className="mb-5 text-center">
                <h2 className="font-display text-[30px] font-bold leading-tight text-bfv-900">Wo möchtest du Fußball schauen?</h2>
                <p className="mt-2 text-sm text-slate-600">Gib deinen Ort ein – die App zeigt dir dann alle BFV-Spiele in der Umgebung.</p>
              </div>

              <section aria-label="Ort wählen" className="space-y-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                <PlaceSearch onSelect={setPlace} autoFocus={false} />

                <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-slate-400" aria-hidden>
                  <span className="h-px flex-1 bg-slate-200" /> oder <span className="h-px flex-1 bg-slate-200" />
                </div>

                <button
                  type="button"
                  onClick={() => setDialogOpen(true)}
                  disabled={geo.locating}
                  className="flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-bfv-700 px-4 py-3 font-display text-lg font-semibold tracking-wide text-white shadow-sm transition hover:bg-bfv-800 disabled:opacity-60"
                >
                  {geo.locating ? <Spinner /> : <IconLocate width={20} height={20} />}
                  {geo.locating ? 'Standort wird ermittelt…' : 'Meinen Standort verwenden'}
                </button>

                {geo.error && (
                  <div role="alert" className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    <span className="flex-1">{geo.error}</span>
                    <button type="button" onClick={geo.clearError} aria-label="Hinweis schließen" className="shrink-0">
                      <IconX width={16} height={16} />
                    </button>
                  </div>
                )}
              </section>

              <ul className="mt-6 grid grid-cols-3 gap-2 text-center text-xs text-slate-600">
                <li className="rounded-2xl bg-white/70 px-2 py-3 ring-1 ring-slate-200">
                  <span className="mb-1 flex justify-center gap-1" aria-hidden>
                    <span className="h-2.5 w-2.5 rounded-full bg-[#2563eb]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#c026d3]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#16a34a]" />
                  </span>
                  Herren, Frauen &amp; Jugend
                </li>
                <li className="rounded-2xl bg-white/70 px-2 py-3 ring-1 ring-slate-200">
                  <IconMap width={18} height={18} className="mx-auto mb-1 text-bfv-700" />
                  Liste &amp; Karte
                </li>
                <li className="rounded-2xl bg-white/70 px-2 py-3 ring-1 ring-slate-200">
                  <IconStar width={18} height={18} className="mx-auto mb-1 text-amber-500" />
                  Meine Vereine
                </li>
              </ul>
            </>
          ) : (
            <ClubStep place={place} onBack={() => setPlace(null)} onDone={onDone} />
          )}

          <p className="mt-6 text-center text-[11px] leading-relaxed text-slate-400">
            Ort und Verein werden nur in diesem Browser gespeichert. Kein offizielles Angebot des BFV.
          </p>
        </div>
      </main>

      <GeolocationDialog open={dialogOpen} onConfirm={() => void locateMe()} onCancel={() => setDialogOpen(false)} />
    </div>
  );
}

function Steps({ step }: { step: 1 | 2 }) {
  return (
    <ol className="mb-5 flex items-center justify-center gap-2 text-xs font-semibold" aria-label={`Schritt ${step} von 2`}>
      {[1, 2].map((n) => (
        <li key={n} className="flex items-center gap-2">
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full ${
              n <= step ? 'bg-bfv-700 text-white' : 'bg-slate-200 text-slate-500'
            }`}
          >
            {n}
          </span>
          <span className={n === step ? 'text-bfv-900' : 'text-slate-400'}>{n === 1 ? 'Ort' : 'Verein'}</span>
          {n === 1 && <span className="mx-1 h-px w-8 bg-slate-300" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}

function ClubStep({
  place,
  onBack,
  onDone,
}: {
  place: SelectedLocation;
  onBack: () => void;
  onDone: (location: SelectedLocation, seed?: ParsedSourceInput) => void;
}) {
  const [link, setLink] = useState('');
  const [error, setError] = useState<string | null>(null);
  const town = townForSearch(place);
  const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(`site:bfv.de/vereine ${town || 'Fußballverein'}`)}`;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseSourceInput(link);
    if (!parsed) {
      setError('Das ist kein bfv.de-Link. Er sieht so aus: bfv.de/vereine/name-des-vereins/…');
      return;
    }
    writeJson('bfv.seed.v1', link.trim()); // auch für spätere Erkundungen merken
    onDone(place, parsed);
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setLink(text.trim());
        setError(null);
      }
    } catch {
      setError('Einfügen ging nicht – bitte lange ins Feld tippen und „Einfügen“ wählen.');
    }
  };

  return (
    <>
      <div className="mb-5 text-center">
        <h2 className="font-display text-[30px] font-bold leading-tight text-bfv-900">Dein Verein</h2>
        <p className="mt-2 text-sm text-slate-600">
          Füge den bfv.de-Link eines Vereins aus deiner Nähe ein – dann findet die App die Spiele rundherum sofort und zuverlässig.
        </p>
      </div>

      <section aria-label="Verein angeben" className="space-y-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="flex items-center gap-2 rounded-xl bg-bfv-50 px-3 py-2 text-sm text-bfv-900">
          <IconPin width={16} height={16} className="shrink-0 text-bfv-700" />
          <span className="min-w-0 flex-1 truncate font-semibold">{place.label}</span>
          <button type="button" onClick={onBack} className="shrink-0 text-xs font-semibold text-bfv-700 underline">
            ändern
          </button>
        </div>

        <ol className="space-y-2 text-sm text-slate-700">
          <li className="flex gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold">1</span>
            <span>
              Verein auf bfv.de öffnen:{' '}
              <a href={searchUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-bfv-700 underline">
                Vereine {town ? `in ${town}` : 'in der Nähe'} suchen <IconExternal width={13} height={13} />
              </a>
            </span>
          </li>
          <li className="flex gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold">2</span>
            <span>Adresse oben im Browser kopieren (z. B. bfv.de/vereine/…/…)</span>
          </li>
          <li className="flex gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold">3</span>
            <span>Hier einfügen:</span>
          </li>
        </ol>

        <form onSubmit={submit} className="space-y-3">
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <IconSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                aria-label="bfv.de-Link deines Vereins"
                className={`${inputClass} pl-9`}
                placeholder="bfv.de/vereine/…"
                value={link}
                onChange={(e) => {
                  setLink(e.target.value);
                  setError(null);
                }}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                inputMode="url"
              />
            </div>
            {typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function' && (
              <button
                type="button"
                onClick={() => void paste()}
                className="shrink-0 rounded-xl bg-slate-100 px-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-200"
              >
                Einfügen
              </button>
            )}
          </div>
          {error && (
            <p role="alert" className="text-xs text-red-600">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={!link.trim()}
            className="flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-bfv-700 px-4 py-3 font-display text-lg font-semibold tracking-wide text-white shadow-sm transition hover:bg-bfv-800 disabled:opacity-50"
          >
            Los geht’s
          </button>
        </form>

        <button
          type="button"
          onClick={() => onDone(place)}
          className="w-full text-center text-xs font-medium text-slate-500 underline hover:text-slate-800"
        >
          Ohne Verein weiter (die App sucht selbst – kann ungenauer sein)
        </button>
      </section>
    </>
  );
}
