// Loading the GBFS feeds and turning them into vehicles and stations
import { GBFS_BASE, GBFS_FEEDS, AUTH_PARAM, vehicleTypeMap, typeKeyFromGbfs } from './config.js';

// Calculate distance using Haversine formula
export function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Fetch one GBFS feed of a provider; null if the provider does not offer it
export async function fetchFeed(providerId, feed) {
  try {
    const response = await fetch(`${GBFS_BASE}/${providerId}/${feed}${AUTH_PARAM}`);
    if (!response.ok) return null;
    const json = await response.json();
    return json.data || null;
  } catch (error) {
    console.warn(`${providerId}/${feed}:`, error);
    return null;
  }
}

// Load all feeds of a provider and turn them into list entries (vehicles and stations)
export async function fetchProvider(provider) {
  const [types, bikes, stationInfo, stationStatus, systemInfo] =
    await Promise.all(GBFS_FEEDS.map(feed => fetchFeed(provider.id, feed)));

  // App and website of the provider (fallback when a vehicle has no own link)
  provider.apps = systemInfo?.rental_apps || null;
  provider.website = systemInfo?.url || null;

  if (!bikes && !stationInfo) {
    return { provider, ok: false, items: [] };
  }

  const typeById = new Map();
  (types?.vehicle_types || []).forEach(t => typeById.set(t.vehicle_type_id, typeKeyFromGbfs(t)));
  const typeKeyFor = (id) => typeById.get(id) || 'bike';

  // Single vehicles (free-floating, or parked at a station)
  const vehicles = (bikes?.bikes || []).map(b => {
    const vehicleType = typeKeyFor(b.vehicle_type_id);
    return {
      kind: 'vehicle',
      id: `${provider.id}:${b.bike_id}`,
      bikeId: b.bike_id,
      provider: provider.id,
      providerName: provider.name,
      lat: b.lat,
      lng: b.lon,
      vehicleType,
      typeInfo: vehicleTypeMap[vehicleType],
      rangeMeters: b.current_range_meters || 0,
      rangeKm: b.current_range_meters ? Math.round(b.current_range_meters / 1000) : null,
      stationId: b.station_id || null,
      rentalUris: b.rental_uris || null,
      available: !b.is_reserved && !b.is_disabled,
    };
  });

  // Stations with their vehicle count per type
  const statusById = new Map((stationStatus?.stations || []).map(s => [s.station_id, s]));
  const stations = new Map();
  (stationInfo?.stations || []).forEach(si => {
    const ss = statusById.get(si.station_id);
    if (!ss) return;
    const typeCounts = {};
    (ss.vehicle_types_available || []).forEach(t => {
      if (t.count > 0) {
        const k = typeKeyFor(t.vehicle_type_id);
        typeCounts[k] = (typeCounts[k] || 0) + t.count;
      }
    });
    stations.set(si.station_id, {
      kind: 'station',
      id: `${provider.id}:station:${si.station_id}`,
      provider: provider.id,
      providerName: provider.name,
      stationName: (si.name || 'Station').trim(),
      lat: si.lat,
      lng: si.lon,
      statusCount: ss.num_bikes_available || 0,
      renting: ss.is_renting !== false && ss.is_installed !== false,
      rentalUris: si.rental_uris || null,
      typeCounts,
      docked: [],
    });
  });

  // Vehicles parked at a station are shown inside that station
  const freeVehicles = vehicles.filter(v => {
    const station = v.stationId && stations.get(v.stationId);
    if (!station) return true;
    station.docked.push(v);
    return false;
  });

  stations.forEach(finishStation);
  const activeStations = [...stations.values()].filter(st => st.count > 0);

  return { provider, ok: true, items: [...freeVehicles, ...activeStations] };
}

// Count, type breakdown and best range of a station
export function finishStation(st) {
  const dockedAvailable = st.docked.filter(v => v.available);
  st.count = Math.max(st.statusCount, dockedAvailable.length);
  st.available = st.renting && st.count > 0;

  // Docked vehicles are the most precise source for the types
  if (dockedAvailable.length > 0 && dockedAvailable.length >= st.count) {
    st.typeCounts = {};
    dockedAvailable.forEach(v => {
      st.typeCounts[v.vehicleType] = (st.typeCounts[v.vehicleType] || 0) + 1;
    });
  }
  const known = Object.values(st.typeCounts).reduce((a, b) => a + b, 0);
  if (known === 0) st.typeCounts = null;

  const mainType = st.typeCounts
    ? Object.entries(st.typeCounts).sort((x, y) => y[1] - x[1])[0][0]
    : (st.docked[0]?.vehicleType || 'bike');
  st.possibleTypes = st.typeCounts ? Object.keys(st.typeCounts) : [mainType];
  st.vehicleType = mainType;
  st.typeInfo = vehicleTypeMap[mainType] || vehicleTypeMap['bike'];

  st.rangeMeters = Math.max(0, ...dockedAvailable.map(v => v.rangeMeters || 0));
  st.rangeKm = st.rangeMeters ? Math.round(st.rangeMeters / 1000) : null;
}

// Number of available vehicles per filter group (ebike, scooter, ...) of a list entry
export function countsByFilter(item) {
  const counts = {};
  if (item.kind === 'station') {
    if (!item.available) return counts;
    if (item.typeCounts) {
      Object.entries(item.typeCounts).forEach(([k, n]) => {
        const f = (vehicleTypeMap[k] || vehicleTypeMap['bike']).filter;
        counts[f] = (counts[f] || 0) + n;
      });
    } else {
      counts[item.typeInfo.filter] = item.count;
    }
  } else if (item.available) {
    counts[item.typeInfo?.filter || 'mbike'] = 1;
  }
  return counts;
}

export function typeSummary(typeCounts) {
  const byLabel = {};
  Object.entries(typeCounts).forEach(([k, n]) => {
    const t = vehicleTypeMap[k] || vehicleTypeMap['bike'];
    const label = `${t.emoji} ${t.label}`;
    byLabel[label] = (byLabel[label] || 0) + n;
  });
  return Object.entries(byLabel).map(([label, n]) => `${n}x ${label}`).join(', ');
}
