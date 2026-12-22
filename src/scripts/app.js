// Map, filters, list and mobile menu
import L from 'leaflet';
import {
  PROVIDERS, DEFAULT_LOCATION, MAX_ITEMS_ON_MAP, MAX_LIST_ROWS, vehicleTypeMap,
} from './config.js';
import { calculateDistance, fetchProvider, countsByFilter, typeSummary } from './data.js';
import {
  escapeHtml, formatDistance, iconContent, stationMarkerSpec, vehicleGroupMarkerSpec,
} from './render.js';
import { createBaseMaps, DEFAULT_BASE_MAP } from './basemaps.js';

// State
// Start point from the URL, e.g. ?lat=47.5596&lng=7.5885&zoom=17 (for devices without GPS,
// such as a Home Assistant dashboard). With coordinates in the URL the app does not ask for the
// position; add &locate=1 to ask anyway.
const urlParams = new URLSearchParams(window.location.search);
function numberParam(names, min, max) {
  for (const name of names) {
    const value = parseFloat(urlParams.get(name));
    if (Number.isFinite(value) && value >= min && value <= max) return value;
  }
  return null;
}
const urlLat = numberParam(['lat'], -90, 90);
const urlLng = numberParam(['lng', 'lon'], -180, 180);
const urlZoom = numberParam(['zoom', 'z'], 3, 20);
const hasUrlLocation = urlLat !== null && urlLng !== null;
const askForPosition = !hasUrlLocation || urlParams.get('locate') === '1';
// ?embed=1: only map and list; without a refresh button the data reloads every minute
const isEmbed = urlParams.get('embed') === '1';
const EMBED_REFRESH_MS = 60 * 1000;

let userLocation = hasUrlLocation ? { lat: urlLat, lng: urlLng } : { ...DEFAULT_LOCATION };
let allVehicles = [];
let filteredVehicles = [];
let map = null;
let markers = [];
let userMarker = null;

// Initialize map
function initMap() {
  map = L.map('map', {
    center: [userLocation.lat, userLocation.lng],
    zoom: urlZoom ?? 16,
    zoomControl: true,
  });

  const baseMaps = createBaseMaps();

  // Restore last chosen map, default to OpenFreeMap Bright
  const savedBase = localStorage.getItem('baseMap');
  const initialBase = baseMaps[savedBase] ? savedBase : DEFAULT_BASE_MAP;
  baseMaps[initialBase].addTo(map);
  L.control.layers(baseMaps, null, { position: 'topright' }).addTo(map);
  map.on('baselayerchange', e => localStorage.setItem('baseMap', e.name));

  const userIcon = L.divIcon({
    className: 'custom-marker',
    html: '<div class="user-marker"></div>',
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
  
  userMarker = L.marker([userLocation.lat, userLocation.lng], { icon: userIcon })
    .addTo(map)
    .bindPopup('Dein Standort');
}

function updateDistances() {
  allVehicles.forEach(v => {
    v.distance = calculateDistance(userLocation.lat, userLocation.lng, v.lat, v.lng);
  });
}

// Load everything (all providers, all of Switzerland)
async function fetchAllProviders() {
  const btn = document.getElementById('refreshBtn');
  btn.classList.add('loading');
  document.getElementById('errorBox').style.display = 'none';
  if (allVehicles.length === 0) {
    document.getElementById('vehicleList').innerHTML = '<div class="loading-spinner">Lädt Daten von allen Anbietern …</div>';
  }

  try {
    const results = await Promise.all(PROVIDERS.map(p => fetchProvider(p)));
    const items = results.flatMap(r => r.items);
    if (items.length === 0) throw new Error('Keine Daten erhalten');

    allVehicles = items;
    updateDistances();
    applyFilters();

    console.table(Object.fromEntries(results.map(r => [r.provider.id, {
      ok: r.ok,
      vehicles: r.items.filter(i => i.kind === 'vehicle').length,
      stations: r.items.filter(i => i.kind === 'station').length,
    }])));

    const failed = results.filter(r => !r.ok).map(r => r.provider.name);
    if (failed.length) {
      document.getElementById('errorBox').style.display = 'flex';
      document.getElementById('errorText').textContent = `Keine Daten von: ${failed.join(', ')}`;
    }
  } catch (error) {
    console.error('Error fetching providers:', error);
    document.getElementById('errorBox').style.display = 'flex';
    document.getElementById('errorText').textContent = `Fehler: ${error.message}`;
  }

  btn.classList.remove('loading');
  document.getElementById('lastUpdate').textContent = `Stand ${new Date().toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' })}`;
}

// Everything in the visible map area that matches the filters, nearest first
function applyFilters() {
  if (!map) return;
  const typeFilter = document.getElementById('typeFilter').value;
  const rangeFilter = parseInt(document.getElementById('rangeFilter').value);
  const bounds = map.getBounds();

  filteredVehicles = allVehicles.filter(v => {
    if (!bounds.contains([v.lat, v.lng])) return false;

    if (typeFilter !== 'all') {
      if (v.kind === 'station') {
        // A station matches if any vehicle type there belongs to the filter group
        const groups = v.possibleTypes.map(k => (vehicleTypeMap[k] || vehicleTypeMap['bike']).filter);
        if (!groups.includes(typeFilter)) return false;
      } else if (v.typeInfo.filter !== typeFilter) {
        return false;
      }
    }

    if (rangeFilter > 0 && v.rangeMeters < rangeFilter) return false;
    return true;
  });

  filteredVehicles.sort((a, b) => a.distance - b.distance);
  updateUI();
}

// Update UI
function updateUI() {
  updateStats();
  updateList();
  updateMarkers();
}

// Update statistics
function updateStats() {
  // Stations count with the number of vehicles they hold
  const totals = {};
  let total = 0;
  filteredVehicles.forEach(item => {
    Object.entries(countsByFilter(item)).forEach(([f, n]) => {
      totals[f] = (totals[f] || 0) + n;
      total += n;
    });
  });

  document.getElementById('statTotal').textContent = total;
  document.getElementById('statEBikes').textContent = totals.ebike || 0;
  document.getElementById('statScooters').textContent = totals.scooter || 0;
  document.getElementById('statBikes').textContent = totals.mbike || 0;
  document.getElementById('statCars').textContent = totals.car || 0;
  document.getElementById('vehicleCount').textContent = filteredVehicles.length;
}

// Update vehicle list
function updateList() {
  const list = document.getElementById('vehicleList');
  
  if (filteredVehicles.length === 0) {
    list.innerHTML = allVehicles.length
      ? '<div class="loading-spinner">Keine Fahrzeuge im Kartenausschnitt</div>'
      : list.innerHTML;
    return;
  }

  const rows = filteredVehicles.slice(0, MAX_LIST_ROWS);
  const more = filteredVehicles.length - rows.length;

  list.innerHTML = rows.map(v => {
    const distanceStr = formatDistance(v.distance);
    
    // Range display
    let rangeHtml = '';
    if (v.rangeKm !== null && v.rangeKm > 0) {
      let rangeClass = 'range';
      if (v.rangeKm < 10) rangeClass += ' critical';
      else if (v.rangeKm < 20) rangeClass += ' low';
      const prefix = v.kind === 'station' ? 'bis ' : '';
      rangeHtml = `<span class="${rangeClass}">${prefix}${v.rangeKm} km</span>`;
    }

    // Title and extra info: stations show their name and vehicle count
    let titleHtml = `${v.providerName} <span class="type">${v.typeInfo.label}</span>`;
    let stationHtml = '';
    if (v.kind === 'station') {
      titleHtml = `<span class="tag">Station</span>${v.providerName} <span class="type">${escapeHtml(v.stationName)}</span>`;
      const what = v.typeCounts ? typeSummary(v.typeCounts) : `${v.count} verfügbar`;
      stationHtml = `<span>${what}</span>`;
    }
    
    // Range bar (for e-vehicles)
    let rangeBarHtml = '';
    if (v.rangeMeters > 0) {
      const maxRange = 80000; // 80km max
      const percent = Math.min(100, (v.rangeMeters / maxRange) * 100);
      let barColor = 'var(--ok)';
      if (percent < 25) barColor = 'var(--bad)';
      else if (percent < 50) barColor = 'var(--low)';
      rangeBarHtml = `
        <div class="range-bar">
          <div class="range-bar-fill" style="width: ${percent}%; background: ${barColor}"></div>
        </div>
      `;
    }
    
    return `
      <div class="vehicle-card ${v.available ? '' : 'unavailable'}" data-id="${escapeHtml(v.id)}">
        <div class="vehicle-card-main">
          <div class="vehicle-icon" style="background: ${v.typeInfo.color}20; color: ${v.typeInfo.color}; border-color: ${v.typeInfo.color}">
            ${iconContent(v)}
          </div>
          <div class="vehicle-info">
            <div class="vehicle-name">${titleHtml}</div>
            <div class="vehicle-meta">
              ${stationHtml}
              ${rangeHtml}
              ${!v.available ? '<span class="warn">Nicht verfügbar</span>' : ''}
            </div>
          </div>
          <div class="vehicle-distance">
            <div class="dist">${distanceStr}</div>
            ${rangeBarHtml}
          </div>
        </div>
      </div>
    `;
  }).join('') + (more > 0
    ? `<div class="loading-spinner">${more} weitere im Ausschnitt – hineinzoomen, um sie zu sehen</div>`
    : '');
}

// Markers stay on the map as long as they do not change, so open popups survive panning
const markerIndex = new Map(); // key -> { marker, signature }

function updateMarkers() {
  const specs = [];
  const tooMany = filteredVehicles.length > MAX_ITEMS_ON_MAP;

  if (!tooMany) {
    filteredVehicles.filter(v => v.kind === 'station').forEach(st => specs.push(stationMarkerSpec(st)));

    // Group single vehicles by location (~10 m)
    const groups = new Map();
    filteredVehicles.filter(v => v.kind !== 'station').forEach(v => {
      const key = `${v.lat.toFixed(4)},${v.lng.toFixed(4)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(v);
    });
    groups.forEach((vehicles, key) => specs.push(vehicleGroupMarkerSpec(key, vehicles)));
  }

  const wanted = new Set();
  specs.forEach(spec => {
    wanted.add(spec.key);
    const signature = spec.html + spec.popup;
    const existing = markerIndex.get(spec.key);
    if (existing && existing.signature === signature) {
      existing.marker._vehicleIds = spec.ids;
      return;
    }
    if (existing) map.removeLayer(existing.marker);
    const icon = L.divIcon({ className: 'custom-marker', html: spec.html, iconSize: [32, 32], iconAnchor: [16, 16] });
    const marker = L.marker([spec.lat, spec.lng], { icon })
      .addTo(map)
      .bindPopup(spec.popup, { maxHeight: 300 });
    marker._vehicleIds = spec.ids;
    markerIndex.set(spec.key, { marker, signature });
  });

  markerIndex.forEach((entry, key) => {
    if (!wanted.has(key)) {
      map.removeLayer(entry.marker);
      markerIndex.delete(key);
    }
  });
  markers = [...markerIndex.values()].map(e => e.marker);

  document.getElementById('zoomHint').style.display = tooMany ? 'block' : 'none';
}

// Focus on a specific vehicle or station
function focusVehicle(id) {
  const vehicle = filteredVehicles.find(v => v.id === id);
  if (!vehicle) return;
  setMenu(false);
  // Markers are rebuilt after the move, so open the popup afterwards
  map.once('moveend', () => {
    const marker = markers.find(m => m._vehicleIds && m._vehicleIds.includes(id));
    if (marker) marker.openPopup();
  });
  map.setView([vehicle.lat, vehicle.lng], Math.max(map.getZoom(), 17));
}

// Get user location
function getUserLocation() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    (position) => {
      userLocation = {
        lat: position.coords.latitude,
        lng: position.coords.longitude
      };
      userMarker.setLatLng([userLocation.lat, userLocation.lng]);
      updateDistances();
      map.setView([userLocation.lat, userLocation.lng], 16); // moveend -> applyFilters
    },
    (error) => console.log('Geolocation error:', error)
  );
}

// ---- Mobile layout: full-screen map, everything else in a slide-in menu ----
const mobileQuery = window.matchMedia('(max-width: 700px)');
const DRAWER_PARTS = ['controls', 'statsGrid', 'listContainer', 'footer'];
const placeholders = new Map();

function setMenu(open) {
  document.body.classList.toggle('menu-open', open);
  document.getElementById('menuBtn').setAttribute('aria-expanded', open);
}

function arrangeLayout() {
  const drawer = document.getElementById('drawer');
  DRAWER_PARTS.forEach(id => {
    const el = document.getElementById(id);
    if (mobileQuery.matches) {
      if (!placeholders.has(id)) {
        const ph = document.createComment(id);
        el.before(ph);
        placeholders.set(id, ph);
      }
      drawer.appendChild(el);
    } else if (placeholders.has(id)) {
      placeholders.get(id).replaceWith(el);
      placeholders.delete(id);
    }
  });
  if (!mobileQuery.matches) setMenu(false);
  if (map) map.invalidateSize();
}

document.getElementById('menuBtn').addEventListener('click', () => {
  setMenu(!document.body.classList.contains('menu-open'));
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
mobileQuery.addEventListener('change', arrangeLayout);

document.getElementById('locateBtn').addEventListener('click', () => {
  map.setView([userLocation.lat, userLocation.lng], Math.max(map.getZoom(), urlZoom ?? 16));
  if (askForPosition) getUserLocation(); // refresh the position if allowed
});

// Event listeners
document.getElementById('refreshBtn').addEventListener('click', fetchAllProviders);
// List rows: one listener for all (rows are re-rendered often)
document.getElementById('vehicleList').addEventListener('click', e => {
  const card = e.target.closest('.vehicle-card');
  if (card) focusVehicle(card.dataset.id);
});
document.getElementById('typeFilter').addEventListener('change', applyFilters);
document.getElementById('rangeFilter').addEventListener('change', applyFilters);

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  arrangeLayout();
  initMap();
  map.on('click', () => setMenu(false));
  // Re-measure once layout and styles are final (otherwise tiles can be offset)
  window.addEventListener('load', () => map.invalidateSize());
  new ResizeObserver(() => map.invalidateSize()).observe(document.getElementById('map'));
  // Show what is in view whenever the map is moved or zoomed
  map.on('moveend', applyFilters);
  if (askForPosition) getUserLocation();
  fetchAllProviders();
  if (isEmbed) setInterval(fetchAllProviders, EMBED_REFRESH_MS);
});
