// Background maps for the layer switcher. None of them needs an API key.
import L from 'leaflet';
import '@maplibre/maplibre-gl-leaflet';

export const DEFAULT_BASE_MAP = 'OpenFreeMap Bright';

export function createBaseMaps() {
  const osmAttr = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  const swisstopoAttr = '&copy; <a href="https://www.swisstopo.admin.ch/">swisstopo</a>';
  const swisstopoUrl = (layer, ext) =>
    `https://wmts.geo.admin.ch/1.0.0/${layer}/default/current/3857/{z}/{x}/{y}.${ext}`;

  return {
    // OpenFreeMap vector map (sharp at every zoom level, no API key)
    'OpenFreeMap Bright': L.maplibreGL({
      style: 'https://tiles.openfreemap.org/styles/bright',
      attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> ' +
        '&copy; <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> ' +
        'Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>',
    }),
    'OSM Dunkel': L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: osmAttr, maxZoom: 19,
      className: 'osm-dark', // CSS filter, see styles
    }),
    'OSM': L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: osmAttr, maxZoom: 19,
    }),
    'OSM Swiss Style': L.tileLayer('https://tile.osm.ch/osm-swiss-style/{z}/{x}/{y}.png', {
      attribution: osmAttr + ', tiles by <a href="https://osm.ch/">osm.ch</a>', maxZoom: 19,
    }),
    'swisstopo Grau': L.tileLayer(swisstopoUrl('ch.swisstopo.pixelkarte-grau', 'jpeg'), {
      attribution: swisstopoAttr, maxZoom: 19, maxNativeZoom: 18,
    }),
    'swisstopo Luftbild': L.tileLayer(swisstopoUrl('ch.swisstopo.swissimage', 'jpeg'), {
      attribution: swisstopoAttr, maxZoom: 20, maxNativeZoom: 20,
    }),
    'CyclOSM (Velo)': L.tileLayer('https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png', {
      attribution: osmAttr + ', style by <a href="https://www.cyclosm.org/">CyclOSM</a>',
      subdomains: 'abc', maxZoom: 20,
    }),
  };
}
