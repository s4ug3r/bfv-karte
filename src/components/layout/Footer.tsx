/** Sichtbare Versionsnummer – zeigt nach dem Hochladen, ob die neue Version läuft. */
export const APP_VERSION = '3.5.0';

interface Props {
  sourceLabel: string;
}

/** Hinweise zu Datenquelle und Datenschutz – eingeklappt, damit die Liste im Vordergrund steht. */
export function Footer({ sourceLabel }: Props) {
  return (
    <footer className="mt-8 border-t border-slate-200 pb-2 pt-3 text-xs leading-relaxed text-slate-500">
      <details className="group">
        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 font-medium [&::-webkit-details-marker]:hidden">
          <span>Quellen &amp; Datenschutz</span>
          <span className="flex items-center gap-2 text-slate-400">
            Version {APP_VERSION}
            <span className="transition group-open:rotate-180" aria-hidden>
              ▾
            </span>
          </span>
        </summary>
        <div className="space-y-1.5 pt-1">
          <p>
            Datenquelle: <span className="font-medium text-slate-700">{sourceLabel}</span>. Ansetzungen können sich
            kurzfristig ändern – maßgeblich sind die Angaben auf bfv.de. Kein offizielles Angebot des BFV.
          </p>
          <p>
            Karte, Ortssuche und Vereinsorte:{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">
              © OpenStreetMap-Mitwirkende
            </a>{' '}
            (Kartenbilder von openstreetmap.org, Suche über Photon/Nominatim). Grundliste der Orte:{' '}
            <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer" className="underline">
              GeoNames
            </a>{' '}
            (CC BY 4.0). Wetter:{' '}
            <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" className="underline">
              Open-Meteo
            </a>{' '}
            (dabei werden nur die Koordinaten der Spielorte übertragen, nicht dein Standort).
          </p>
          <p>
            Datenschutz: Dein GPS-Standort wird nur nach Zustimmung abgefragt und nicht weitergegeben. Beim
            Anzeigen der Karte lädt dein Browser Kartenbilder von den Servern der OpenStreetMap Foundation; dabei
            wird – wie bei jedem Seitenaufruf – deine IP-Adresse übertragen. Zuletzt gewählter Standort, Filter,
            gemerkte Vereine und Zwischenspeicher liegen nur lokal in deinem Browser.
          </p>
        </div>
      </details>
    </footer>
  );
}
