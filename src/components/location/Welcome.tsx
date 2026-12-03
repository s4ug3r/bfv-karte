/**
 * Erster Start: Es gibt keinen vorgegebenen Ort – der Nutzer sucht seinen Ort oder nutzt GPS.
 * Erst danach erscheinen Liste, Karte und Umgebungserkundung.
 */
import { useState } from 'react';
import { useGeolocation } from '../../hooks/useGeolocation';
import type { SelectedLocation } from '../../types/filters';
import { Header } from '../layout/Header';
import { IconLocate, IconMap, IconStar, IconX, Spinner } from '../ui';
import { GeolocationDialog } from './GeolocationDialog';
import { PlaceSearch } from './PlaceSearch';

interface Props {
  onSelect: (location: SelectedLocation) => void;
}

export function Welcome({ onSelect }: Props) {
  const geo = useGeolocation();
  const [dialogOpen, setDialogOpen] = useState(false);

  const locateMe = async () => {
    setDialogOpen(false);
    const pos = await geo.locate();
    if (pos) onSelect({ ...pos, label: 'Mein Standort', source: 'geolocation' });
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main className="flex flex-1 items-start justify-center px-4 pb-10 pt-8 sm:items-center sm:pt-10">
        <div className="w-full max-w-md">
          <div className="mb-6 text-center">
            <h2 className="font-display text-[32px] font-bold leading-tight text-bfv-900">Wo möchtest du Fußball schauen?</h2>
            <p className="mt-2 text-sm text-slate-600">
              Gib deinen Ort ein – die App zeigt dir dann alle BFV-Spiele in der Umgebung.
            </p>
          </div>

          <section aria-label="Ort wählen" className="space-y-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <PlaceSearch onSelect={onSelect} autoFocus={false} />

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

          <p className="mt-6 text-center text-[11px] leading-relaxed text-slate-400">
            Dein Ort wird nur in diesem Browser gespeichert. Kein offizielles Angebot des BFV.
          </p>
        </div>
      </main>

      <GeolocationDialog open={dialogOpen} onConfirm={() => void locateMe()} onCancel={() => setDialogOpen(false)} />
    </div>
  );
}
