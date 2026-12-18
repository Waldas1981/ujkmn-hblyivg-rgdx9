# Pinpoint

Pinpoint is a browser-only, no-install practice helper for GeoGuessr clues. Type a place name or a readable sign to look up possible places, then inspect the map and copy the coordinates. Decimal and degrees/minutes/seconds (DMS) coordinate pairs are parsed locally, even when offline.

It is an independent practice aid—not affiliated with GeoGuessr—and is designed for solo practice or after-round review. It does not connect to GeoGuessr, inspect game tabs, or retrieve live-round locations.

## Run it

There is no build step, package install, account, or extension. Serve this folder with Python:

```sh
python3 -m http.server 4173 --bind 0.0.0.0
```

Then open `http://localhost:4173` in a browser. Or publish the static files with GitHub Pages (or any static web host).

## How it works

- **Screenshot preview:** Optional PNG, JPG, or WebP preview, handled as a local browser object URL. The image is not uploaded and is not OCR-scanned; use it as a visual reference while you read a clue.
- **Place-name search:** When you submit a name, address, or landmark, the search text is sent to the public OpenStreetMap Nominatim service. Results include coordinates and an OpenStreetMap preview. Searches are manual—not autocomplete—and the app waits at least 1.1 seconds between uncached requests to respect the public service's rate limit.
- **Coordinates:** Decimal pairs such as `35.6595, 139.7005` and DMS pairs such as `51° 30' 26\" N, 0° 7' 39\" W` are parsed in your browser. Copy the result or open it in a full map.

## Privacy

There is no app backend, analytics, or account. A screenshot stays in the current browser tab. If you submit a place-name search, that text is sent to OpenStreetMap Nominatim so it can return matches. Coordinate parsing does not make a network request; selecting a result loads an OpenStreetMap map preview.

## Tests

The coordinate parser uses only Node's built-in test runner:

```sh
node --test tests/coordinates.test.js
```

## Attribution

Map search and map tiles are provided by OpenStreetMap/Nominatim. OpenStreetMap data is © OpenStreetMap contributors and is available under the Open Database License (ODbL). Please follow the [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/) when using the public search service.
