<p align="center">
  <img alt="A trail route coloured by gradient, with its elevation profile" src="docs/images/desktop-en.webp" width="900">
</p>

<h1 align="center">gpxsketch</h1>

<p align="center">
  <b>Sketch it. Send it. Run it.</b><br>
  Draw a route in the browser, see every climb before you meet it, and put it on your watch.
</p>

<p align="center">
  <a href="https://github.com/bahattincinic/gpxsketch/actions/workflows/deploy.yml"><img alt="Build" src="https://github.com/bahattincinic/gpxsketch/actions/workflows/deploy.yml/badge.svg"></a>
  <img alt="TypeScript 7" src="https://img.shields.io/badge/TypeScript-7-3178c6">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61dafb">
  <img alt="MapLibre 6" src="https://img.shields.io/badge/MapLibre-6-295daa">
  <img alt="Biome" src="https://img.shields.io/badge/lint-Biome-60a5fa">
  <img alt="English and Turkish" src="https://img.shields.io/badge/languages-EN%20%C2%B7%20TR-10191b">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-5fe3a1"></a>
</p>

<p align="center">
  <b><a href="https://bahattincinic.github.io/gpxsketch/">Open the app</a></b> · <a href="README.tr.md">Türkçe</a>
</p>

<p align="center">
  <img alt="Three suggested 10 km loops" src="docs/images/phone-loops-en.webp" width="200">
  <img alt="A route with coach notes on the map and profile" src="docs/images/phone-map-en.webp" width="200">
  <img alt="Coach notes with expected times" src="docs/images/phone-notes-en.webp" width="200">
  <img alt="Steps for a Polar watch" src="docs/images/phone-send-en.webp" width="200">
</p>

Made for a coach who plans on a computer and a team that opens the route on their phones. No account, no
API key, no backend: the build is a folder of static files on GitHub Pages.

|              |                                                                               |
| ------------ | ----------------------------------------------------------------------------- |
| Sports       | Run · Trail · Road · Gravel · MTB · Open-water swim                           |
| Watches      | Garmin · Polar · anything that takes GPX ([docs/watches.md](docs/watches.md)) |
| Architecture | [docs/architecture.md](docs/architecture.md)                                  |
| Roadmap      | [docs/roadmap.md](docs/roadmap.md)                                            |

---

## What it does

### "Give me 10 km"

Pick a start and a distance, get three loops with their climb and expected time. Dead ends are cut and
routes that mostly repeat themselves are thrown away.

### Draw with a tap

Each tap extends the route along real roads and trails, with a router profile per sport. Drag a point,
pull the line to reshape it, close the loop, go out and back, reverse, undo. Swims and off-path sections
are drawn freehand.

### See the climbs

The route and its profile share one set of gradient colours. Slide along the profile and the spot lights
up on the map.

<p align="center">
  <img alt="The same route in 3D, in the day theme" src="docs/images/terrain-day.webp" width="900">
</p>

Contours, hillshade, trails and 3D terrain come in a night and a day theme drawn for this app.

### Know the effort

Set your flat pace and gpxsketch estimates the time, slope by slope: running from the energy cost of hills,
cycling from constant power. Climbs are listed with length, gain and gradient, and drinking water near the route
is one tap away.

### Coach notes

"Go to tempo", "take a gel": pinned to a spot on the route, listed with the time the athlete should get there.

### Send a link, not a file

The whole route, notes included, lives inside the link. The coach pastes it in a chat, the athlete sees exactly what was
drawn, and nothing is stored on a server.

### Works without a connection

Save a route to **My routes** and download its map. The line, profile, notes and the map around it then open with no signal. Drawing new routes, loop suggestions and search still need the internet.

Install it from the browser: Safari's Share → Add to Home Screen on iPhone, the install button in Chrome. On Windows, an installed gpxsketch can open `.gpx` files directly.

### Onto the watch

GPX export with steps for Garmin and Polar. Polar squeezes long routes to 500 or 1,500 points depending on the
model, so gpxsketch trims to that limit first and keeps the points that shape the corners.

---

## Quick start

Prerequisite: Node 24 or newer.

```bash
npm install
npm run dev        # local server
npm run check      # Biome, TypeScript, unit tests
npm run build      # static site in dist/
npm run test:e2e   # browser tests against dist/, outside services stubbed
```

## Publish and release

Every push to `main` is linted, type-checked, tested, built and published to GitHub Pages. Pull requests
get the same checks. In a fork, set **Settings → Pages → Source** to **GitHub Actions** once.

```bash
npm version minor            # or patch / major: bumps the version, commits and tags
git push --follow-tags       # the tag creates a GitHub release with notes and a zip of the site
```

## Repository layout

```
src/lib/     route maths, routers, GPX, links, store (no UI)
src/ui/      map, profile, panels
e2e/         browser tests, desktop and phone
docs/        architecture, watch guide, roadmap
.github/     checks, Pages deployment, releases
```

## Services it relies on

| Service                                                                                   | Used for                           |
| ----------------------------------------------------------------------------------------- | ---------------------------------- |
| [OpenFreeMap](https://openfreemap.org)                                                    | map tiles                          |
| [BRouter](https://brouter.de) and [Valhalla (FOSSGIS)](https://valhalla.openstreetmap.de) | routing, each the other's fallback |
| [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/)                      | elevation, contours, hillshade     |
| [Photon](https://photon.komoot.io)                                                        | place search                       |

These are free services without guarantees. The points you place and the places you search for are sent to
them; your saved draft stays in your browser. For heavy use, host your own router.

Map data © OpenStreetMap contributors.

## License

[MIT](LICENSE)
