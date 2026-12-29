# Architecture

A React app over a small store, with all route maths in plain functions that have no UI dependency.

| Path                         | Role                                               |
| ---------------------------- | -------------------------------------------------- |
| `src/lib/geo.ts`             | distance, interpolation, simplification            |
| `src/lib/profile.ts`         | smoothed elevation, climb totals, gradient colours |
| `src/lib/router.ts`          | BRouter and Valhalla, retry and fallback           |
| `src/lib/elevation.ts`       | heights sampled from terrain tiles                 |
| `src/lib/gpx.ts`, `share.ts` | GPX files and share links                          |
| `src/lib/store.ts`           | the route document, undo, editing actions          |
| `src/ui/mapStyle.ts`         | our own map style, night and day                   |
| `src/ui/MapView.tsx`         | MapLibre, drawing and dragging                     |

## Decisions worth knowing

**A route is pins plus legs.** A leg is `snap` (routed), `free` (straight) or `fixed` (its shape came from a file, a link or an edit). Fixed legs are never re-routed unless one of their pins moves, so an opened GPX keeps its shape.

**Geometry is cached outside the undo history.** Undo swaps small documents and never asks a router again.

**An unfinished route cannot be sent.** `pack()` returns null while any leg is loading or failed. A failed leg is shown dashed, and the user chooses between retrying and a straight line.

**Links hold the finished shape, not just the pins.** Routers change over time; the athlete must get what the coach drew. The route is simplified to 2 m and at most 1,200 points (more only if there are more pins), delta-encoded, deflated and put after `#`, which browsers do not send to the server.

**Climb is an estimate.** Heights are smoothed over about 80 m and changes under 3 m are ignored. Totals will differ somewhat from other apps and from a barometric watch.

**Be gentle with community servers.** At most two routing requests run at once. Browser tests stub every outside service.

## Tests

- `src/**/*.test.ts`: maths, file formats, fallback order and editing rules (Vitest).
- `e2e/`: drawing, sharing, failure and import on desktop and phone sizes (Playwright).

## Lint rules switched off

Biome's recommended set applies, except: `useExhaustiveDependencies` (map effects deliberately run on specific changes, such as a new style, and read the rest through refs), `noNonNullAssertion`, `noDescendingSpecificity`, and `useSemanticElements` (it suggests `fieldset` for button groups).
