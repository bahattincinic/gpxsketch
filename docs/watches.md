# Getting a route onto a watch

A website cannot write to a watch directly. The file goes through the maker's own app or site.

## Garmin

- **iPhone:** Send to watch → Garmin → Share GPX → Garmin Connect. If it is not listed, use the computer steps.
- **Computer:** download the GPX, then connect.garmin.com → Training → Courses → Import → Send to device → sync.
- **Android:** opening a GPX with Garmin Connect has been [reported as unreliable](https://forums.garmin.com/apps-software/mobile-apps-web/f/garmin-connect-mobile-andriod/424495/garmin-connect-app-not-opening-gpx). The computer steps are the fallback.

## Polar

1. Send to watch → Polar → pick the model → Download GPX.
2. Upload it on flow.polar.com under Favorites → [Import route](https://support.polar.com/en/how-to-import-route).
3. Sync with the Polar Flow app.

Polar compresses long routes to 500 points (Grit X, Grit X Pro, Pacer Pro, Vantage V, V2) or 1,500 (Grit X2, Grit X2 Pro, Street X, Vantage M3, V3). gpxsketch trims to that limit first, keeping the points that shape the corners. Watches without route guidance cannot follow a route.

## Coach notes

Notes are always visible in the shared link. Garmin and other GPX files also carry them as waypoints, but whether a watch shows those depends on the model. Polar files leave them out.

## Still to be tested on real devices

- [ ] Garmin through the iPhone share sheet
- [ ] Garmin through connect.garmin.com
- [ ] Polar through flow.polar.com
- [ ] Notes as waypoints on a Garmin watch
