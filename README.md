# BFV Spiele in der Nähe

Responsive Web-App, die Fußballspiele des Bayerischen Fußball-Verbands (BFV) auf einer interaktiven OpenStreetMap-Karte und in einer Liste anzeigt – gefiltert nach Umkreis, Zeitraum, Herren/Frauen/Jugend, Altersklasse/Liga und Freitext.

**Stack:** React 18 · TypeScript · Tailwind CSS 4 · Vite · TanStack React Query · Leaflet + OpenStreetMap · Leaflet.markercluster · Photon/Nominatim (Ortssuche)

> **Ohne Google, ohne Kosten:** Karte, Ortssuche und das Verorten der Vereine laufen komplett über OpenStreetMap. Es wird kein API-Schlüssel und kein Rechnungskonto benötigt.

> **Datenquelle:** Echte Spiele kommen über die Bibliothek [`bfv-api`](https://github.com/SebastianSiedler/bfv-api-js) (v1.4.0) von der BFV-Widget-Schnittstelle. Sie ist **inoffiziell** und kennt keine Umkreissuche – deshalb **erkundet die App die Umgebung einmalig selbst** (Vereine finden, verorten, Mannschaften sammeln). Danach genügen Standort und Radius, um alle Spiele in der Nähe zu sehen. Details unter [BFV-Datenquelle](#bfv-datenquelle).

---

## Schnellstart

```bash
npm install
cp .env.example .env        # optional, alles hat sinnvolle Standardwerte
npm run dev                 # http://localhost:5173
```

Weitere Befehle:

| Befehl | Zweck |
|---|---|
| `npm run build` | Produktions-Build nach `dist/` (ohne Typprüfung, damit Deployments robust sind) |
| `npm run check` | Typprüfung + Unit-Tests |
| `npm run places` | Ortsverzeichnis Bayern neu von OpenStreetMap laden (`public/data/orte-bayern.csv`; passiert beim Build automatisch, höchstens wöchentlich) |
| `npm run preview` | Produktions-Build lokal ansehen |
| `npm test` | Unit-Tests (Entfernung, Zeitzonen, Klassifizierung, Duplikate, Normalisierung, BFV-Links/-Spiele, Umgebungserkundung) |
| `npm run typecheck` | Nur TypeScript prüfen |

Beim ersten Start erkundet die App die Umgebung automatisch und zeigt danach alle Spiele im Umkreis. Ein Vereins-Link ist nicht nötig; optional beschleunigt der bfv.de-Link eines Vereins aus der Nähe die erste Erkundung.

---

## Online stellen (Web-App für alle)

Die App ist eine reine Web-Anwendung: `npm run build` erzeugt den Ordner `dist/` mit HTML, JS und CSS. Wichtig: Der BFV erlaubt keine direkten Browser-Aufrufe von fremden Domains (CORS). Deshalb leitet die App alle BFV-Anfragen über die Pfade **`/bfv-api`** (Widget-Schnittstelle) und **`/bfv-web`** (Vereinsseiten auf bfv.de) der eigenen Domain – der Hoster muss diese Pfade weiterleiten. Für Netlify und Vercel ist das schon eingerichtet:

**Netlify (am einfachsten, ohne Git):**
1. Lokal `npm install` und `npm run build` ausführen.
2. Auf [app.netlify.com/drop](https://app.netlify.com/drop) den Ordner `dist/` ins Browserfenster ziehen.
3. Fertig – die Datei `dist/_redirects` (aus `public/_redirects`) richtet den Proxy automatisch ein.

Hinweis: Umgebungsvariablen (`.env`) werden beim Build eingebacken – also vor `npm run build` eintragen.

**Netlify mit Git** (automatisches Deployment): Repository verbinden; `netlify.toml` ist vorhanden.

**Vercel:** Repository importieren, Framework „Vite“; `vercel.json` enthält Proxy und SPA-Weiterleitung. Keine Umgebungsvariablen nötig.

**Andere Hoster** (Apache, nginx, GitHub Pages …): `/bfv-api/*` muss auf `https://widget-prod.bfv.de/api/service/widget/v1/*` und `/bfv-web/*` auf `https://www.bfv.de/*` weitergeleitet werden. GitHub Pages kann das nicht – dort bräuchtest du einen kleinen externen Proxy und setzt `VITE_BFV_PROXY_URL` auf dessen Adresse.

---

## Karte & Ortssuche (OpenStreetMap)

- **Karte:** [Leaflet](https://leafletjs.com/) mit den Standard-Kacheln von `tile.openstreetmap.org`. Die Namensnennung „© OpenStreetMap“ ist Pflicht und steht unten rechts in der Karte. Die freien OSM-Kacheln sind für überschaubaren Verkehr gedacht ([Nutzungsrichtlinie](https://operations.osmfoundation.org/policies/tiles/)); bei sehr vielen Nutzern einen Kachel-Anbieter eintragen (`TILE_URL` in `src/components/map/MapView.tsx`).
- **Ortssuche:** Vorschläge beim Tippen über [Photon](https://photon.komoot.io/), Enter sucht zuerst im eingebauten Ortsverzeichnis Bayern, sonst Photon/Nominatim.
- **Vereinsorte:** Ortsname aus dem Vereinsnamen → Ortsverzeichnis Bayern (sofort, ohne Anfrage), sonst Photon/Nominatim. Gleichnamige Orte werden zugunsten des Gegner-Vereins aufgelöst. Ergebnisse werden 30 Tage im Browser gespeichert.
- **Vereinsverzeichnis:** Beim Build erstellt `scripts/fetch-clubs.mjs` ein Verzeichnis aller BFV-Vereine (`public/data/vereine-bayern.json`: ID, Name, eine Mannschaft) über die Spielpläne der Widget-Schnittstelle – etwa eine Anfrage pro Verein, 4 parallel, 7 Tage im Build-Cache. Die Erkundung startet damit direkt bei den Vereinen im Umkreis des Nutzers. Fehlt das Verzeichnis, wandert sie wie bisher von einem eingebauten Startverein in die Gegend.
- **Datenschritt beim Build:** Ein Vite-Plugin (`vite.config.ts`) ruft `fetch-places.mjs` und `fetch-clubs.mjs` vor jedem Produktions-Build auf – auch wenn der Hoster direkt `vite build` startet. Fehler brechen den Build nie ab; `SKIP_DATA_FETCH=1` überspringt den Schritt. Von Hand: `npm run places`, `npm run clubs`.
- **Ortsverzeichnis:** vollständig aus OpenStreetMap (`public/data/orte-bayern.csv`, beim Build über Overpass erzeugt) oder – falls das beim Build scheitert – die fest eingebaute Grundliste aller Städte und Gemeinden (`public/data/orte-bayern-basis.csv`, aus [GeoNames](https://www.geonames.org/), CC BY 4.0). Das vollständige Verzeichnis lädt der Browser dann im Hintergrund nach.
- **Route:** „Route öffnen“ startet die Navigation in Google Maps bzw. der Karten-App des Handys – das ist ein normaler Link und verursacht keine Kosten.

---

## Konfiguration (`.env`)

| Variable | Bedeutung | Standard |
|---|---|---|
| `VITE_BFV_DATA_PROVIDER` | `bfv` \| `rest` \| `static` | `rest`, falls Base-URL gesetzt, sonst `bfv` |
| `VITE_BFV_PROXY_URL` | Pfad/URL des Proxys zur BFV-Widget-Schnittstelle | `/bfv-api` |
| `VITE_BFV_WEB_PROXY_URL` | Pfad/URL des Proxys zu www.bfv.de (Vereinsseiten) | `/bfv-web` |
| `VITE_BFV_SEED` | eingebauter Startverein (bfv.de-Link), ab dem die erste Erkundung in die gewählte Gegend wandert – am besten ein Verein aus der Region, in der die App meist genutzt wird | eingebaute Mannschaft |
| `VITE_WEATHER` | Wetter zum Anpfiff über Open-Meteo (`false` schaltet ab) | `true` |
| `VITE_BFV_MATCH_URL_TEMPLATE` | Link zur Spieldetailseite, `{matchId}` wird ersetzt | `https://www.bfv.de/ergebnisse/spiel/-/{matchId}` |
| `VITE_BFV_API_BASE_URL` | Basis-URL deines Backends (`/matches`-Endpunkt) | – |
| `VITE_BFV_API_AREA_QUERY` | `true`, wenn das Backend nach `lat/lng/radiusKm` filtert | `true` |
| `VITE_BFV_STATIC_URL` | URL eines JSON-Exports (Provider `static`) | `/data/matches.json` |

---

## Funktionen

- **Standort:** Ortssuche über OpenStreetMap mit Vorschlägen beim Tippen (Bayern), „Meinen Standort verwenden“ (Browser-Geolocation nach Einwilligungsdialog). **Kein vorgegebener Ort:** Beim ersten Öffnen fragt ein Startbildschirm in zwei Schritten nach dem eigenen Ort (Suche oder GPS) und dem bfv.de-Link eines Vereins aus der Nähe (mit Suchhilfe und Einfügen-Knopf). Der Verein ist der Startpunkt der ersten Umgebungssuche; überspringen ist möglich, dann hilft das Vereinsverzeichnis.
- **Umkreis:** 5 / 10 / 20 / 30 / 50 / 100 km – als Kreis auf der Karte dargestellt.
- **Übersichtliche Bedienung:** Oben nur Standort (antippen öffnet die Ortssuche) und Kategorie-Chips; alle weiteren Filter und die Umgebungserkundung liegen in einem eigenen Bereich („Filter“), der am Handy von unten und am Desktop von rechts hereinfährt. Die Erkundung erscheint in der Liste nur, wenn etwas zu tun ist.
- **Hallenspiele:** Hallen-Kreismeisterschaften, Futsal und (im Winter) Turniergruppen wie „U19 Grp. A_06.12_Ort“ werden als **Halle** markiert; Filter „Spielart: Alle / Feld / Halle“ mit Zählern.
- **Turniere gebündelt:** Hallenspiele derselben Turniergruppe am selben Tag erscheinen ab 3 Spielen als eine aufklappbare Turnier-Karte (lesbarer Name, Zeitraum, Spiele, Mannschaften, Ergebnisse).
- **Ergebnisse von heute:** Heute schon gespielte Partien bleiben mit Endstand in der Liste (bzw. „Ergebnis folgt“, solange der BFV noch keins hat).
- **Teilen-Links:** „Teilen“ verschickt einen Link in die App (`/?spiel=…&lat=…&lng=…&ort=…`), der Ort und Spieldetails direkt öffnet – auch bei Leuten, die die App noch nie benutzt haben.
- **Spieldetails:** Ein Tipp auf ein Spiel (oder „Details“ auf der Karte) öffnet Route, Karte, Kalender, Teilen, bfv.de sowie – bei BFV-Daten – die Ligatabelle (beide Teams hervorgehoben), die Form der letzten 5 Spiele (S/U/N) und die nächsten Spiele beider Mannschaften.
- **Wetter zum Anpfiff:** Über Open-Meteo (kostenlos, ohne Schlüssel); gesendet werden nur die auf ~10 km gerundeten Koordinaten der Spielorte. Abschaltbar mit `VITE_WEATHER=false`.
- **Meine Vereine:** Stern neben einem Verein merkt ihn (alle Mannschaften, nur in diesem Browser). Oben erscheinen die nächsten Spiele und die Ergebnisse der letzten 8 Tage der gemerkten Vereine; der Schalter „Nur diese zeigen“ filtert Liste und Karte.
- **Als Nächstes:** Die drei Spiele, die als Nächstes anfangen – laufende Spiele sind mit „läuft“ markiert und bleiben bis ca. 110 Minuten nach Anpfiff sichtbar.
- **Offline-Modus:** Ein Service Worker (`public/sw.js`) speichert die App-Dateien; ohne Netz startet die App mit den zuletzt geladenen Spielen und einem Hinweisbalken. BFV-Anfragen und Kartenbilder laufen nie über diesen Speicher.
- **Spiel teilen & Kalender:** Jedes Spiel lässt sich per Teilen-Menü (WhatsApp, Signal …) verschicken oder als Termin (.ics) in den Kalender übernehmen.
- **Als App installierbar:** Web-App-Manifest und Icons (Standort-Pin mit Ball auf BFV-Blau) – am Handy über „Zum Home-Bildschirm“ wie eine App nutzbar.
- **Dunkles Design:** Folgt automatisch der Geräteeinstellung – inklusive abgedunkelter Karte. Umgesetzt über Farb-Rollen (`surface`, `ink`, `accent`, `onbrand`, `maptint`) in `src/index.css`.
- **Vereinswappen:** Spielkarten und Details zeigen das Wappen, sofern der Verein es beim BFV freigegeben hat (sonst ein farbiges Kürzel). Die Bilder kommen direkt vom BFV-Medienserver (app.bfv.de), gesperrte Wappen werden nicht angezeigt.
- **Handy-Komfort:** Die Kopfzeile blendet sich beim Runterscrollen aus und beim Hochscrollen wieder ein; „Zieh zum Aktualisieren“ oben in der Liste holt frische Spielpläne.
- **Filter:** Alle / Herren / Frauen / Jugend (mit Trefferzählern; Juniorinnen zählen zur Jugend), Zeitraum (Heute, Dieses Wochenende, 7/14/30 Tage, eigener Zeitraum), Altersklasse U7–U19 bzw. Ligastufe (Bayernliga … B-Klasse), Freitext für Verein, Liga oder Ort.
- **Karte:** Marker in **Blau (Herren, „H“)**, **Grün (Jugend, „J“)**, **Grau (unklar, „?“)**, Marker-Clustering, InfoWindow mit Datum/Uhrzeit, Paarung, Liga, Spielstätte, Entfernung, „Route öffnen“ und BFV-Link. Mehrere Spiele auf derselben Anlage werden minimal versetzt, damit jedes anklickbar bleibt.
- **Liste:** nach Spieltag gruppiert, sortiert nach Anstoß (dann Entfernung), mit „Auf Karte zeigen“ (zentriert + öffnet InfoWindow) und „Route öffnen“.
- **Ansichten:** Beides / Karte / Liste – mobil untereinander, ab 1024 px nebeneinander.
- **Zustände:** Skeleton beim Laden, Fehler mit „Erneut versuchen“, leere Ergebnisse mit Ein-Klick-Vorschlägen (Umkreis erweitern, 30 Tage, Filter zurücksetzen), Hinweis bei nicht verortbaren Spielen, Weiterverwendung des Caches bei Netzwerkfehlern.

### Wichtige Regeln

- Es werden **nur Spiele innerhalb des Radius** angezeigt – die Entfernung wird immer clientseitig per **Haversine** geprüft, auch wenn das Backend schon filtert.
- **Duplikate** (gleiche Spielstätte + gleiche Anstoßzeit + gleiche Paarung) werden zusammengeführt; fehlende Angaben wie der BFV-Link werden aus dem Duplikat übernommen. Die Paarung gehört bewusst zum Schlüssel: Auf großen Anlagen laufen samstags oft mehrere *verschiedene* Jugendspiele parallel – die sollen sichtbar bleiben.
- Nur **zukünftige** Spiele werden angezeigt.
- **Zeitzone:** Alle Berechnungen (Tagesgrenzen, Wochenende, Anzeige) erfolgen in `Europe/Berlin` inkl. Sommer-/Winterzeit – unabhängig von der Zeitzone des Geräts (getestet).

---

## Caching

| Was | Wo | Dauer | Begründung |
|---|---|---|---|
| Spiele | React Query, persistiert in `localStorage` | frisch 15 min, verworfen nach 6 h | Ansetzungen ändern sich (Verlegungen, Absagen) – im Hintergrund wird nach 15 min aktualisiert, alte Daten bleiben bis dahin sofort sichtbar |
| Geocoding-Treffer | `localStorage` | 30 Tage | Spielstätten ziehen nicht um; spart API-Kosten |
| Fehlgeschlagenes Geocoding | `localStorage` | 1 Tag | Korrigierte Adressen greifen schnell |
| Filter (ohne Freitext) | `localStorage` | dauerhaft | Komfort |
| Standort | **nicht gespeichert** | – | Datenschutz |

Bei Quellen **ohne Flächenabfrage** (`static`) hängt der Cache-Key nicht vom Standort ab – Standort- oder Radiuswechsel lösen keinen neuen Abruf aus. Bei Quellen **mit Flächenabfrage** wird der Mittelpunkt auf ~1 km gerundet und der Radius um 2 km gepuffert, damit kleine Verschiebungen den Cache treffen. Kategorie-, Freitext- und Altersklassenfilter wirken nur lokal und sind sofort da.

Ein Formatwechsel des Caches wird über `cacheVersion` in `src/config.ts` erzwungen.

---

## Datenschutz

- **Keine Google-Dienste.** Die Karte lädt Kartenbilder von den Servern der OpenStreetMap Foundation; dabei wird – wie bei jedem Seitenaufruf – die IP-Adresse übertragen. Ortssuche über Photon (komoot) bzw. Nominatim, Wetter über Open-Meteo (nur Spielort-Koordinaten). Die Fußzeile weist darauf hin.
- **Standort** wird nur nach ausdrücklicher Zustimmung im eigenen Dialog und anschließend über die Browserabfrage ermittelt, nur im Browser verarbeitet und nicht gespeichert. Bei Quellen mit Flächenabfrage wird der auf ~1 km gerundete Mittelpunkt an das eigene Backend gesendet.
- Für den Produktivbetrieb gehören diese Dienste (OpenStreetMap, Photon/Nominatim, Open-Meteo) in die Datenschutzerklärung; prüfe die Anforderungen (DSGVO/TTDSG) mit deinem Datenschutzbeauftragten.

---

## BFV-Datenquelle

### Ausgangslage

Der BFV bietet keine offizielle, öffentlich dokumentierte API. Die App nutzt deshalb die Community-Bibliothek **[`bfv-api`](https://github.com/SebastianSiedler/bfv-api-js) v1.4.0** (MIT, nicht vom BFV). Sie spricht die Widget-Schnittstelle `https://widget-prod.bfv.de/api/service/widget/v1` an, die der BFV für Vereins-Widgets betreibt. Diese Schnittstelle ist undokumentiert und kann sich jederzeit ändern – für einen dauerhaften, öffentlichen Betrieb solltest du beim BFV nachfragen und schonend mit Anfragen umgehen (die App lädt max. 3 Anfragen parallel und cacht 15 Minuten).

### Provider `bfv` (Standard): Umkreissuche durch Umgebungserkundung

Die Widget-Schnittstelle beantwortet nur „Welche Spiele hat Mannschaft X?“ – nicht „Was spielt in der Nähe?“. Die App baut sich deshalb ein **eigenes Verzeichnis der Umgebung** auf:

```
Startpunkt (ein Verein/eine Mannschaft/eine Liga aus der Nähe)
  → Verein: alle Mannschaften (bfv.de-Vereinsseite /vereine/verein/{clubId})
  → jede Mannschaft: Spielplan (bfv-api listMatches)
  → Gegner-Vereine → offizieller Name (getClubInformationById) → verorten (Ortsverzeichnis Bayern bzw. Photon/Nominatim)
       liegt im Umkreis (+3 km Rand)? → ebenfalls erkunden
       liegt außerhalb?               → merken, nicht weiter verfolgen
```

Weil Ligen regional organisiert sind, erreicht diese Breitensuche praktisch alle Vereine im Umkreis – inklusive aller Jugendteams (über die Vereinsseite). Nur ganz isolierte Vereine ohne Spiele gegen Nachbarn würden fehlen.

- **Kein Startpunkt nötig:** Kennt die App in der Gegend noch keinen Verein, „wandert“ sie von einem bekannten oder eingebauten Verein (`VITE_BFV_SEED`) über die Spielpläne dorthin: Sie erkundet immer den Gegner-Verein, der dem gewählten Standort am nächsten liegt. Auf dieser Wanderung werden Vereine nur grob über den Ortsnamen im kostenlosen Ortsverzeichnis verortet; genauer gesucht wird erst in Zielnähe. Optional kann man einen Vereins-Link angeben – das geht schneller.
- **Dauer:** abhängig vom Radius, grob 1 Min. bei 10–20 km, mehrere Minuten bei 50 km (Fortschrittsanzeige, abbrechbar; Zwischenstände werden gespeichert). Sicherheitsgrenze: 800 Vereine.
- **Gespeichert** im Browser (`localStorage`, Schlüssel `bfv.area.v1`) für **30 Tage**; danach wird neu erkundet, weil sich Mannschafts-IDs zur Saison ändern können.
- **Danach:** Bei jeder Suche lädt die App die Spielpläne aller Mannschaften der Vereine im gewählten Radius (max. 3 parallel, 60 Minuten Cache – der BFV-Server soll nicht unnötig belastet werden). Ein kleinerer Radius bedeutet weniger Anfragen.
- **Spielort:** Die Schnittstelle liefert keine Spielstätten. Spielort = verorteter Platz des Heimvereins, markiert als „über den Heimverein ermittelt – ohne Gewähr“ (Ausweichplätze oder Spielgemeinschaften können abweichen).
- **Kosten:** keine – alle Ortsdienste sind kostenlos. Die Erkundung schont Photon/Nominatim, weil die meisten Vereine schon über das eingebaute Ortsverzeichnis gefunden werden (Ergebnisse 30 Tage gespeichert).

Genutzte Endpunkte:

| Quelle | Endpunkt | Wofür |
|---|---|---|
| bfv-api `listMatches` | `/team/{teamPermanentId}/matches` | Spielplan je Mannschaft (Datum, Uhrzeit, Teams, Vereine, Liga, Mannschaftstyp) |
| bfv-api `getClubInformationById` | `/club/{clubId}/info` | offizieller Vereinsname (für die Ortssuche) |
| bfv-api `getCompetitionTable` | `/competition/{compoundId}/table` | Startpunkt per Liga-Link |
| bfv.de Vereinsseite | `/vereine/verein/{clubId}` | alle Mannschaften eines Vereins (Links `/mannschaften/<name>/<ID>`) – dasselbe Vorgehen nutzt das Projekt `Paul1404/bfv-api` |

**Weitere Hinweise:**
- Das Format von `kickoffDate`/`kickoffTime` ist in `bfv-api` nicht dokumentiert. Der Parser versteht `07.11.2026`, `Sa, 07.11.26`, `2026-11-07` und ISO-Zeitpunkte. Spiele ohne Termin werden ausgelassen.
- Der Link zur Spieldetailseite folgt dem Muster der bfv.de-Seiten (`/ergebnisse/spiel/-/{matchId}`); anpassbar über `VITE_BFV_MATCH_URL_TEMPLATE`.
- Der Proxy `/bfv-web` leitet nur an www.bfv.de weiter. Wer die App öffentlich betreibt, sollte das Aufkommen im Blick behalten und beim BFV nachfragen.

### Architektur: austauschbarer Data-Provider

Die gesamte Datenbeschaffung steckt hinter einem Interface (`src/types/provider.ts`):

```ts
interface MatchDataProvider {
  readonly id: string;
  readonly label: string;
  readonly supportsAreaQuery: boolean; // kann die Quelle nach lat/lng/radius filtern?
  fetchMatches(query: { center; radiusKm; from: Date; to: Date }, signal?): Promise<Match[]>;
}
```

Mitgeliefert:

| Provider | Datei | Einsatz |
|---|---|---|
| `bfv` | `services/providers/bfvWidgetProvider.ts` | **Standard:** echte Spiele über `bfv-api` mit Umkreissuche (über die erkundete Umgebung) |
| `rest` | `services/providers/restApiProvider.ts` | Eigenes Backend / Proxy / offizielle API-Anbindung |
| `static` | `services/providers/staticJsonProvider.ts` | Vorab exportierter Datensatz als JSON-Datei |

Eine neue Quelle (z. B. eine künftige offizielle BFV-API) implementiert das Interface und wird in `services/providers/index.ts` registriert – sonst ändert sich nichts. Kann die Quelle nicht nach Fläche filtern, setzt sie `supportsAreaQuery = false`; die App lädt dann alle Spiele im Zeitraum und filtert clientseitig nach Entfernung.

### REST-Schnittstelle (Vertrag für `rest`)

```
GET {VITE_BFV_API_BASE_URL}/matches?from=2026-11-06T23:00:00.000Z&to=2026-11-13T22:59:59.999Z&lat=48.26&lng=11.43&radiusKm=22
```

`lat`, `lng`, `radiusKm` werden nur gesendet, wenn `VITE_BFV_API_AREA_QUERY=true`. Antwort: Array oder `{ "matches": [...] }`:

```json
{
  "matches": [
    {
      "id": "02IS7R9AJG000000VS5489B4VSBVSTLT",
      "kickoff": "2026-11-08T14:00:00+01:00",
      "homeTeam": "Heimverein",
      "awayTeam": "Gastverein",
      "competition": "Kreisliga 1",
      "category": "herren",
      "ageClass": null,
      "venue": {
        "name": "Sportanlage Musterstadt",
        "street": "Sportplatzstraße 1",
        "postalCode": "85221",
        "city": "Dachau",
        "lat": 48.2603,
        "lng": 11.4342
      },
      "detailUrl": "https://www.bfv.de/spiele/..."
    }
  ]
}
```

Der Normalisierer (`services/providers/normalize.ts`) ist tolerant:

- **Pflicht:** Anstoß, Heimteam, Gastteam. Datensätze ohne diese werden übersprungen.
- **Anstoß:** ISO mit Offset, ISO ohne Offset (= Berliner Zeit) oder `datum` + `uhrzeit` (`07.11.2026` + `15:00 Uhr`).
- **Deutsche Feldnamen** werden verstanden: `heim`, `gast`, `liga`, `spielstaette`, `strasse`, `plz`, `ort`, …
- **Kategorie/Altersklasse** fehlen? → heuristische Einordnung aus Liga/Teamnamen (`U15`, `C-Junioren`, `Kreisliga`, `Reserve`, …). Frauen- und Freundschaftsspiele landen als „unklar“ (grau).
- **Koordinaten** fehlen? → Photon/Nominatim (gecacht, wenige parallele Anfragen).
- **Links** werden nur als `http(s)` übernommen.

### Beispiel-Backend

`server/example-backend.mjs` ist ein abhängigkeitsfreies Node-Backend, das einen JSON-Export mit Zeitraum- und Umkreisfilter über `/matches` bereitstellt (inkl. CORS). Es ist die Stelle, an der du später eine offizielle Schnittstelle oder einen genehmigten Crawler anbindest – API-Schlüssel gehören dorthin, **nie** in `VITE_`-Variablen.

```bash
node server/example-backend.mjs ./daten/matches.json   # http://localhost:8787/matches
# .env der App:
VITE_BFV_API_BASE_URL=http://localhost:8787
```

### Vorab exportierter Datensatz (`static`)

Eine JSON-Datei im Format von `public/data/matches.example.json` nach `public/data/matches.json` legen (z. B. nächtlich per Skript erzeugt) und `VITE_BFV_DATA_PROVIDER=static` setzen. Am besten liefert der Export Koordinaten gleich mit – bei einem bayernweiten Datensatz ohne Koordinaten würde sonst jede Spielstätte einmal geocodiert (danach 30 Tage gecacht).

---

## Projektstruktur

```
src/
├── App.tsx                     Layout, Zustand, Zusammenspiel der Bereiche
├── main.tsx                    React Query + localStorage-Persistenz
├── config.ts                   Umgebungsvariablen, Standardwerte, Cache-Zeiten
├── components/
│   ├── filters/FilterPanel     Umkreis, Kategorie, Zeitraum, Altersklasse/Liga, Suche
│   ├── layout/                 Header, Footer (Quelle, Datenschutz, Widerruf)
│   ├── location/               Ortssuche (PlaceAutocompleteElement), Geolocation-Dialog
│   ├── map/                    MapPanel (Einwilligung), MapView (Marker, Cluster, Kreis), InfoWindow-Inhalt
│   ├── results/                Liste, Karte je Spiel, Trefferzeile, Lade-/Fehler-/Leerzustände
│   ├── area/AreaPanel          Umgebungserkundung: Startpunkt, Fortschritt, Status
│   └── ui.tsx                  Icons, Segmented Control, Button-Stile
├── hooks/                      useMatches, useAreaDiscovery, useGeolocation, useWeather, usePersistentState
├── services/
│   ├── bfv/                    bfv-api-Client (über Proxy), Umgebungserkundung (discovery), Verzeichnis (areaIndex)
│   ├── googleMaps.ts           Orts- und Adresssuche mit 30-Tage-Cache (nutzt OpenStreetMap; Google nur, falls je wieder eingebunden)
│   ├── matchService.ts         Pipeline: Laden → Geocoding → Radius/Zeit → Duplikate → Filter
│   └── providers/              Data-Provider (bfv, rest, static) + Normalisierung
├── types/                      Match, Filter, Provider-Interface
└── utils/                      Haversine, Zeitzonen/Datum, Klassifizierung, Duplikate, Text
server/example-backend.mjs      Beispiel-Backend für den REST-Provider
public/_redirects, vercel.json  Proxys /bfv-api → widget-prod.bfv.de und /bfv-web → www.bfv.de beim Hosting
```

---

## Bekannte Grenzen & Ideen

- Die BFV-Widget-Schnittstelle ist **inoffiziell**; Änderungen beim BFV können den Abruf brechen. Dann `bfv-api` aktualisieren (`npm update bfv-api`).
- Spielorte sind über den Heimverein **geschätzt** (siehe oben).
- Entfernungen sind **Luftlinie**; die tatsächliche Fahrstrecke zeigt „Route öffnen“ in Google Maps.
- Die Herren/Frauen/Jugend-Heuristik deckt die üblichen BFV-Bezeichnungen ab; liefert die Quelle `category`, wird diese verwendet.
- Mögliche Erweiterungen: Frauen als eigene Kategorie, Favoriten-Vereine, Kalender-Export (ICS), PWA/Offline-Modus, Fahrzeit statt Luftlinie (Distance Matrix / Routes API).
