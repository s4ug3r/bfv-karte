/**
 * Interaktive Karte mit OpenStreetMap (Leaflet): farbige Marker, Gruppierung, Suchradius und Popups.
 * Kostenlos und ohne Schlüssel. Über das Ref-Handle kann die Liste ein Spiel fokussieren.
 */
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { SelectedLocation } from '../../types/filters';
import type { LatLng, MatchWithDistance } from '../../types/match';
import { CATEGORY_COLOR } from '../../utils/classify';
import { spreadOverlapping } from '../../utils/maps';
import { createInfoWindowContent } from './infoWindowContent';

export interface MapViewHandle {
  /** Zentriert die Karte auf das Spiel und öffnet sein Popup. */
  focusMatch: (id: string) => void;
}

interface Props {
  location: SelectedLocation;
  radiusKm: number;
  matches: MatchWithDistance[];
  /** "Details" im Popup */
  onOpenDetails?: (id: string) => void;
}

const GLYPH: Record<MatchWithDistance['category'], string> = { herren: 'H', frauen: 'F', jugend: 'J', unbekannt: '?' };

/** OpenStreetMap-Standardkacheln – Namensnennung ist Pflicht (unten rechts in der Karte). */
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

/** Tropfenförmiger Marker in Kategoriefarbe mit Buchstabe (H/F/J). */
function pinIcon(category: MatchWithDistance['category']): L.DivIcon {
  const color = CATEGORY_COLOR[category];
  return L.divIcon({
    className: 'bfv-pin',
    html: `<svg width="30" height="40" viewBox="0 0 30 40" aria-hidden="true">
      <path d="M15 39s13-13.3 13-23.5A13 13 0 0 0 2 15.5C2 25.7 15 39 15 39Z" fill="${color}" stroke="#fff" stroke-width="2.5"/>
      <text x="15" y="20" text-anchor="middle" font-family="Barlow, sans-serif" font-size="13" font-weight="700" fill="#fff">${GLYPH[category]}</text>
    </svg>`,
    iconSize: [30, 40],
    iconAnchor: [15, 39],
    popupAnchor: [0, -34],
  });
}

/** Gruppen-Kreis: dunkelblau mit Anzahl, wächst mit der Menge. */
function clusterIcon(cluster: L.MarkerCluster): L.DivIcon {
  const count = cluster.getChildCount();
  const size = Math.round(Math.min(56, 30 + Math.log2(count) * 6));
  return L.divIcon({
    className: 'bfv-cluster',
    html: `<div style="width:${size}px;height:${size}px;font-size:${count > 99 ? 12 : 13}px">${count}</div>`,
    iconSize: [size, size],
  });
}

const centerIcon = L.divIcon({
  className: '',
  html: '<div class="relative h-4 w-4 rounded-full text-bfv-600"><div class="bfv-pulse relative h-4 w-4 rounded-full border-2 border-white bg-bfv-600 shadow-md"></div></div>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

export const MapView = forwardRef<MapViewHandle, Props>(function MapView({ location, radiusKm, matches, onOpenDetails }, ref) {
  const onOpenDetailsRef = useRef(onOpenDetails);
  onOpenDetailsRef.current = onOpenDetails;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterRef = useRef<L.MarkerClusterGroup | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const centerMarkerRef = useRef<L.Marker | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const matchesRef = useRef<MatchWithDistance[]>(matches);
  const locationRef = useRef(location);
  matchesRef.current = matches;
  locationRef.current = location;

  const popupContent = (match: MatchWithDistance) =>
    createInfoWindowContent(match, { lat: locationRef.current.lat, lng: locationRef.current.lng }, () =>
      onOpenDetailsRef.current?.(match.id),
    );

  const fitRadius = () => {
    const map = mapRef.current;
    const circle = circleRef.current;
    if (map && circle) map.fitBounds(circle.getBounds(), { padding: [16, 16] });
  };

  // ─── Karte einmalig initialisieren ───────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const center: L.LatLngExpression = [location.lat, location.lng];
    // zoomSnap 0.25: Der Umkreis füllt die Karte gut aus (ganze Zoomstufen wären oft zu klein)
    const map = L.map(containerRef.current, { center, zoom: 11, zoomSnap: 0.25, zoomDelta: 1, zoomControl: true, attributionControl: true });
    map.attributionControl.setPrefix(false);
    L.tileLayer(TILE_URL, { maxZoom: 19, attribution: ATTRIBUTION, crossOrigin: true }).addTo(map);
    circleRef.current = L.circle(center, {
      radius: radiusKm * 1000,
      color: '#144e9c',
      opacity: 0.6,
      weight: 2,
      fillColor: '#648abc',
      fillOpacity: 0.06,
      interactive: false,
    }).addTo(map);
    centerMarkerRef.current = L.marker(center, {
      icon: centerIcon,
      keyboard: false,
      zIndexOffset: 2000,
      title: 'Gewählter Standort',
    }).addTo(map);
    clusterRef.current = L.markerClusterGroup({
      iconCreateFunction: clusterIcon,
      showCoverageOnHover: false,
      maxClusterRadius: 50,
      spiderfyOnMaxZoom: true,
    }).addTo(map);
    mapRef.current = map;
    fitRadius();

    // War die Karte beim Start ausgeblendet (Handy: Listen-Tab), muss Leaflet seine Größe neu
    // messen, sobald sie sichtbar wird – sonst bleiben Kacheln grau.
    let popupOpen = false;
    map.on('popupopen', () => (popupOpen = true));
    map.on('popupclose', () => (popupOpen = false));
    const el = containerRef.current;
    let wasHidden = el.clientWidth === 0 || el.clientHeight === 0;
    const ro = new ResizeObserver(() => {
      const hidden = el.clientWidth === 0 || el.clientHeight === 0;
      if (!hidden) map.invalidateSize();
      if (wasHidden && !hidden && !popupOpen) fitRadius();
      wasHidden = hidden;
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      clusterRef.current = null;
      circleRef.current = null;
      centerMarkerRef.current = null;
      markersRef.current.clear();
    };
    // nur beim ersten Rendern
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── Standort + Radius ───────────────────────────────────────────────────
  useEffect(() => {
    const center: L.LatLngExpression = [location.lat, location.lng];
    circleRef.current?.setLatLng(center).setRadius(radiusKm * 1000);
    centerMarkerRef.current?.setLatLng(center);
    fitRadius();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location, radiusKm]);

  // ─── Spiel-Marker ────────────────────────────────────────────────────────
  useEffect(() => {
    const cluster = clusterRef.current;
    if (!cluster) return;
    const withLocation = matches.filter((m): m is MatchWithDistance & { venue: { location: LatLng } } => !!m.venue.location);
    const positions = spreadOverlapping(withLocation.map((m) => ({ id: m.id, position: m.venue.location })));
    const markers = new Map<string, L.Marker>();
    for (const m of withLocation) {
      const pos = positions.get(m.id) ?? m.venue.location;
      const marker = L.marker([pos.lat, pos.lng], {
        icon: pinIcon(m.category),
        title: `${m.homeTeam} – ${m.awayTeam}`,
        alt: `${m.homeTeam} gegen ${m.awayTeam}`,
        riseOnHover: true,
      });
      marker.bindPopup(() => popupContent(m), {
        maxWidth: 320,
        minWidth: 260,
        className: 'bfv-popup',
        // Oben Platz lassen für Zoom-Knöpfe und die Zusammenfassung am Handy
        autoPanPaddingTopLeft: L.point(56, 64),
        autoPanPaddingBottomRight: L.point(12, 24),
      });
      markers.set(m.id, marker);
    }
    cluster.clearLayers();
    cluster.addLayers([...markers.values()]);
    markersRef.current = markers;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches]);

  useImperativeHandle(ref, () => ({
    focusMatch: (id: string) => {
      const map = mapRef.current;
      const marker = markersRef.current.get(id);
      const cluster = clusterRef.current;
      if (!map || !marker || !cluster) return;
      map.invalidateSize();
      // Weit genug hineinzoomen, damit die Gruppe sich auflöst, dann Popup öffnen
      cluster.zoomToShowLayer(marker, () => marker.openPopup());
    },
  }));

  return (
    <div
      ref={containerRef}
      className="h-full w-full bg-[#e8eef5]"
      role="region"
      aria-label="Karte mit Spielen in der Nähe"
    />
  );
});
