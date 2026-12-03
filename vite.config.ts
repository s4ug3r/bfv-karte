import { execFileSync } from 'node:child_process';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Proxy für die BFV-Widget-Schnittstelle: Der Browser ruft "/bfv-api/..." auf der eigenen
 * Domain auf, Vite leitet an widget-prod.bfv.de weiter. So gibt es keine CORS-Probleme.
 * Für das Hosting übernehmen public/_redirects (Netlify) bzw. vercel.json dieselbe Aufgabe.
 */
const bfvProxy = {
  '/bfv-api': {
    target: 'https://widget-prod.bfv.de',
    changeOrigin: true,
    secure: true,
    rewrite: (path: string) => path.replace(/^\/bfv-api/, '/api/service/widget/v1'),
  },
  // Vereinsseiten von bfv.de (Liste aller Mannschaften eines Vereins) für die Umgebungserkundung
  '/bfv-web': {
    target: 'https://www.bfv.de',
    changeOrigin: true,
    secure: true,
    rewrite: (path: string) => path.replace(/^\/bfv-web/, ''),
  },
};

/**
 * Vor jedem Produktions-Build die Datendateien erzeugen (Ortsverzeichnis Bayern, Vereinsverzeichnis).
 * Als Vite-Plugin, damit es auch läuft, wenn der Hoster direkt "vite build" aufruft statt
 * "npm run build". Fehler brechen den Build nie ab. SKIP_DATA_FETCH=1 überspringt den Schritt.
 */
function prebuildData(): Plugin {
  return {
    name: 'bfv-prebuild-data',
    apply: 'build',
    buildStart() {
      if (process.env.SKIP_DATA_FETCH) return;
      for (const script of ['scripts/fetch-places.mjs', 'scripts/fetch-clubs.mjs']) {
        try {
          execFileSync(process.execPath, [script], { stdio: 'inherit' });
        } catch (err) {
          console.warn(`[Daten] ${script} fehlgeschlagen:`, (err as Error).message);
        }
      }
    },
  };
}

// https://vite.dev/config/ – vitest/config erweitert die Vite-Konfiguration um "test".
export default defineConfig({
  plugins: [react(), tailwindcss(), prebuildData()],
  build: {
    rollupOptions: {
      output: {
        // Bibliotheken in eigene Dateien: Nach einem App-Update lädt der Browser nur den
        // geänderten App-Teil neu, die großen Bibliotheken bleiben im Zwischenspeicher.
        manualChunks: {
          react: ['react', 'react-dom'],
          query: ['@tanstack/react-query', '@tanstack/react-query-persist-client', '@tanstack/query-sync-storage-persister'],
          bfv: ['bfv-api', 'axios'],
          maps: ['leaflet', 'leaflet.markercluster'],
        },
      },
    },
  },
  // host + allowedHosts: Zugriff vom Handy (WLAN) bzw. über Tailscale/Cloudflare-Tunnel erlauben
  server: { proxy: bfvProxy, host: true, allowedHosts: ['.ts.net', '.trycloudflare.com'] },
  preview: { proxy: bfvProxy, host: true, allowedHosts: ['.ts.net', '.trycloudflare.com'] },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
