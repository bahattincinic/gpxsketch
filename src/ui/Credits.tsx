/** The map data licences require these names to stay reachable from the map. */
export function Credits() {
  const links = [
    ['© OpenStreetMap', 'https://www.openstreetmap.org/copyright'],
    ['© OpenMapTiles', 'https://openmaptiles.org/'],
    ['OpenFreeMap', 'https://openfreemap.org'],
    ['Terrain Tiles', 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md'],
  ]
  return (
    <div className="credits">
      {links.map(([name, url]) => (
        <a key={url} href={url} target="_blank" rel="noopener">
          {name}
        </a>
      ))}
    </div>
  )
}
