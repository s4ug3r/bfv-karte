import { Suspense, forwardRef, lazy } from 'react';
import type { SelectedLocation } from '../../types/filters';
import type { MatchWithDistance } from '../../types/match';
import { Spinner } from '../ui';
import type { MapViewHandle } from './MapView';

// Kartenbibliothek (Leaflet) erst laden, wenn die Karte gebraucht wird – hält den Start klein
const MapView = lazy(() => import('./MapView').then((m) => ({ default: m.MapView })));

interface Props {
  location: SelectedLocation;
  radiusKm: number;
  matches: MatchWithDistance[];
  onOpenDetails?: (id: string) => void;
}

/** Kartenbereich (OpenStreetMap) mit Ladeanzeige. */
export const MapPanel = forwardRef<MapViewHandle, Props>(function MapPanel(props, ref) {
  return (
    <Suspense
      fallback={
        <div className="flex h-full w-full items-center justify-center bg-[#e8eef5] text-sm text-slate-600">
          <Spinner className="mr-2 text-bfv-700" /> Karte wird geladen…
        </div>
      }
    >
      <MapView ref={ref} {...props} />
    </Suspense>
  );
});
