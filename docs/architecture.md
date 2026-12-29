# Architecture

A React app over a small store, with all route maths in plain functions that have no UI dependency.

| Path                           | Role                                               |
| ------------------------------ | -------------------------------------------------- |
| `src/lib/geo.ts`               | distance, interpolation, simplification            |
| `src/lib/profile.ts`           | smoothed elevation, climb totals, gradient colours |
| `src/lib/router.ts`            | BRouter and Valhalla, retry and fallback           |
| `src/lib/elevation.ts`         | heights sampled from terrain tiles                 |
| `src/lib/loops.ts`             | loop suggestions                                   |
| `src/lib/pace.ts`              | time and pace estimates                            |
| `src/lib/climbs.ts`            | climb detection                                    |
| `src/lib/notes.ts`, `water.ts` | coach notes, drinking water                        |
| `src/lib/gpx.ts`, `share.ts`   | GPX files and share links                          |
| `src/lib/store.ts`             | the route document, undo, editing actions          |
| `src/ui/mapStyle.ts`           | our own map style, night and day                   |
| `src/ui/MapView.tsx`           | MapLibre, drawing and dragging                     |

## Decisions worth knowing

**A route is pins plus legs.** A leg is `snap` (routed), `free` (straight) or `fixed` (its shape came from a file, a link or an edit). Fixed legs are never re-routed unless one of their pins moves, so an opened GPX keeps its shape.

**Geometry is cached outside the undo history.** Undo swaps small documents and never asks a router again.

**An unfinished route cannot be sent.** `pack()` returns null while any leg is loading or failed. A failed leg is shown dashed, and the user chooses between retrying and a straight line.

**Links hold the finished shape, not just the pins.** Routers change over time; the athlete must get what the coach drew. The route is simplified to 2 m and at most 1,200 points (more only if there are more pins), delta-encoded, deflated and put after `#`, which browsers do not send to the server.

**Climb is an estimate.** Heights are smoothed over about 80 m and changes under 3 m are ignored. Totals will differ somewhat from other apps and from a barometric watch.

**Loops are found by resizing.** Three points on a circle through the start are routed, the measured distance rescales the circle, and up to three rounds bring it close. Dead ends are cut, loops that repeat more than 40% of their ground or miss the distance by over 20% are dropped, and up to five directions are tried to find three. Valhalla goes first here because it answers multi-point requests much faster than BRouter.

**Time is an estimate from flat pace.** Running uses the energy cost of slopes from Minetti et al. (2002), with the downhill gain capped at 12%. Cycling keeps power constant, for an assumed 83 kg of rider and bike, with a speed cap downhill. Neither knows about surface, heat, wind, traffic lights or tired legs. Each athlete's pace stays on their device and is not part of a link.

**Climbs** need at least 15 m of gain over 200 m on foot, or 25 m over 400 m by bike, at 3% or more. Bike categories use length times gradient.

**Notes are pinned to a place and a distance.** The place survives edits; the distance tells the way out from the way back when they share a path. Links carry notes; GPX files carry them as waypoints, except for Polar, where that is untested.

**Be gentle with community servers.** At most two routing requests run at once, Valhalla gets at most one per second, and drinking water is only looked up when asked for. Browser tests stub every outside service.

## Tests

- `src/**/*.test.ts`: maths, file formats, fallback order and editing rules (Vitest).
- `e2e/`: drawing, sharing, failure and import on desktop and phone sizes (Playwright).

## Lint rules switched off

Biome's recommended set applies, except: `useExhaustiveDependencies` (map effects deliberately run on specific changes, such as a new style, and read the rest through refs), `noNonNullAssertion`, `noDescendingSpecificity`, and `useSemanticElements` (it suggests `fieldset` for button groups).

## Offline

`src/sw.js` is the service worker. `vite.config.ts` writes the list of built files and a content hash into it.

- **App files** live in a cache named after the hash. A new version downloads in the background and waits; the user sees "A new version is ready" and decides when to reload.
- **Maps** live in `gpxsketch-map`, filled by `src/lib/offline.ts` when a route's map is downloaded: map tiles at zoom 0–14 within about 1 km of the route, elevation tiles at zoom 7–13 with the neighbours contour lines need, and the label fonts. Tile addresses are stored without OpenFreeMap's weekly data version.
- **Limits** follow OpenFreeMap's terms for offline use: 3,000 tiles, 50 MB, 4 requests at a time.
- **Routes** are share-link codes in `localStorage` (`src/lib/library.ts`). Deleting one keeps the tiles other saved routes still use.

On iPhone the installed app and Safari have separate storage, and links always open in Safari. "My routes" therefore has a field for pasting a link.
