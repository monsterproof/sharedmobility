# Shared Mobility Basel

Karte mit allen freien Velos, E-Bikes, Scootern und Autos der Sharing-Anbieter in Basel,
live mit Reichweite. Daten: [sharedmobility.ch](https://sharedmobility.ch) (Bundesamt für Energie, Open Data, GBFS 2.3).

Gebaut mit [Astro](https://astro.build), [Leaflet](https://leafletjs.com) und
[MapLibre](https://maplibre.org) für die OpenFreeMap-Karte.

## Lokal starten

```sh
cp .env.example .env   # E-Mail-Adresse für sharedmobility.ch eintragen
npm install
npm run dev            # http://localhost:4321
```

`npm run build` erzeugt die statische Seite in `dist/`.

## Startpunkt über die URL

Für Geräte ohne GPS (z. B. ein Home-Assistant-Dashboard) lässt sich der Startpunkt in der URL setzen:

```
https://<user>.github.io/<repository>/?lat=47.5478&lng=7.5895&zoom=17
```

| Parameter | Bedeutung |
|---|---|
| `lat`, `lng` (oder `lon`) | Startpunkt; gilt auch als eigener Standort (blauer Punkt, Entfernungen in der Liste) |
| `zoom` | Zoomstufe beim Start (3–20, Standard 16) |
| `locate=1` | trotz Koordinaten nach dem GPS-Standort fragen |
| `embed=1` | nur Karte und Liste, randlos (unter 900 px Breite nur die Karte); Daten werden jede Minute neu geladen |

Beispiel für eine Home-Assistant-Webseiten-Karte:

```
https://<user>.github.io/<repository>/?lat=47.5478&lng=7.5895&zoom=17&embed=1
```

Mit Koordinaten in der URL fragt die App nicht nach dem Standort. Ohne Parameter startet sie am
Bahnhof Basel SBB und springt zum GPS-Standort, sobald der Browser ihn freigibt.

## Auf GitHub Pages veröffentlichen

1. Repository auf GitHub anlegen und den Code auf `main` pushen.
2. *Settings → Pages → Build and deployment → Source:* **GitHub Actions** wählen.
3. *Settings → Secrets and variables → Actions → Variables:* Variable **`GBFS_AUTH`** mit der
   E-Mail-Adresse anlegen.
4. Der Workflow `.github/workflows/deploy.yml` baut und veröffentlicht bei jedem Push auf `main`,
   unter `https://<user>.github.io/<repository>/`.

> Hinweis: sharedmobility.ch verlangt eine gültige E-Mail-Adresse als `Authorization`. Weil die Seite
> die Daten direkt im Browser lädt, steht diese Adresse in der veröffentlichten Seite und ist für
> Besucher sichtbar.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/pages/index.astro` | Seite, setzt die Komponenten zusammen |
| `src/components/` | Kopfzeile, Zahlen, Filter, Karte, Liste, Fusszeile |
| `src/styles/global.css` | Gestaltung inkl. Handy-Layout |
| `src/scripts/config.js` | Anbieter, Fahrzeugtypen, Einstellungen |
| `src/scripts/data.js` | Laden der GBFS-Feeds, Stationen und Fahrzeuge |
| `src/scripts/render.js` | HTML für Marker, Popups, App-Links |
| `src/scripts/basemaps.js` | Hintergrundkarten |
| `src/scripts/app.js` | Karte, Filter, Liste, Handy-Menü |
| `public/logos/` | Logos der Anbieter (App-Icons) |
