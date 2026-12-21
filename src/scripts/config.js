// Providers, vehicle types and settings

// Providers via sharedmobility.ch (GBFS 2.3). Each has up to four feeds:
// vehicle_types, free_bike_status (vehicles with range), station_information, station_status.
// Everything is loaded once for all of Switzerland; the map shows what lies in view.
export const GBFS_BASE = 'https://sharedmobility.ch/v2/gbfs';
export const GBFS_FEEDS = ['vehicle_types', 'free_bike_status', 'station_information', 'station_status', 'system_information'];
export const PROVIDERS = [
  { id: 'velospot', name: 'Velospot' },
  { id: 'pickebike_basel', name: 'Pick-e-Bike' },
  { id: 'voiscooters.com', name: 'Voi' },
  { id: 'bolt_basel', name: 'Bolt' },
  { id: 'lime_basel', name: 'Lime' },
  { id: 'bird-basel', name: 'Bird' },
  { id: 'dott_basel', name: 'Dott' },
  { id: 'nextbike_ch', name: 'Nextbike' },
  { id: 'carvelo2go', name: 'Carvelo2go' },
  { id: 'mobility', name: 'Mobility' },
  { id: '2em_cars', name: '2EM Car Sharing' },
  { id: 'quickrent', name: 'QuickRent' },
  { id: 'sponti', name: 'Sponti-Car' },
];

// App links the GBFS feeds get wrong or do not have. Checked against the providers'
// universal-link files (/.well-known/apple-app-site-association and assetlinks.json).
//   app:   link that opens the app (null: no working app link known)
//   store: app store pages, web: website
export const APP_OVERRIDES = {
  // The feed links to pickebike://…, which the app does not open.
  // Pick-e-Bike's universal links are https://pickebike.ch/qr/<vehicle> (the QR codes on the bikes).
  'pickebike_basel': {
    app: (item) => {
      const id = (item.rentalUris?.ios || item.rentalUris?.android || '').match(/vehicle_id=([^&]+)/)?.[1];
      return `https://pickebike.ch/qr/${id || ''}`;
    },
  },
  // No app link in the feed; every lime.bike link is a universal link into the app
  'lime_basel': {
    app: () => 'https://lime.bike/',
    store: { ios: 'https://apps.apple.com/ch/app/id1199780189' },
    web: 'https://www.li.me',
  },
  // Mobility and Sponti publish no app link at all: website, plus the store page
  'mobility': {
    app: null,
    store: { ios: 'https://apps.apple.com/ch/app/id1620189067' },
    web: 'https://www.mobility.ch',
  },
  'sponti': {
    app: null,
    store: { ios: 'https://apps.apple.com/ch/app/id1338748932' },
    web: 'https://app.ibiola.com',
  },
};

// Which link of rental_uris / rental_apps to use
export const PLATFORM = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  ? 'ios'
  : /Android/.test(navigator.userAgent) ? 'android' : 'web';

// sharedmobility.ch asks for a valid e-mail address as "Authorization".
// Set PUBLIC_GBFS_AUTH in .env (local) or as GitHub repository variable (deploy).
const GBFS_AUTH = import.meta.env.PUBLIC_GBFS_AUTH || '';
export const AUTH_PARAM = GBFS_AUTH ? `?Authorization=${encodeURIComponent(GBFS_AUTH)}` : '';

// More entries in view than this: no markers, ask to zoom in (keeps the map fast)
export const MAX_ITEMS_ON_MAP = 1500;
// Rows rendered in the list (nearest first)
export const MAX_LIST_ROWS = 200;

// Vehicle types shown in the app
export const vehicleTypeMap = {
  'ebike': { emoji: '⚡', color: '#3b82f6', label: 'E-Bike', filter: 'ebike' },
  'mbike': { emoji: '🚲', color: '#10b981', label: 'Velo', filter: 'mbike' },
  'bike': { emoji: '🚲', color: '#10b981', label: 'Velo', filter: 'mbike' },
  'scooter': { emoji: '🛴', color: '#8b5cf6', label: 'E-Scooter', filter: 'scooter' },
  'cargo': { emoji: '📦', color: '#14b8a6', label: 'Cargo-Bike', filter: 'cargo' },
  'cargo_ebike': { emoji: '📦', color: '#6366f1', label: 'E-Cargo', filter: 'cargo' },
  'car': { emoji: '🚗', color: '#f59e0b', label: 'Auto', filter: 'car' },
  'ecar': { emoji: '🚗', color: '#f59e0b', label: 'E-Auto', filter: 'car' },
  'emoped': { emoji: '🛵', color: '#ec4899', label: 'E-Moped', filter: 'moped' },
  'moped': { emoji: '🛵', color: '#ec4899', label: 'Moped', filter: 'moped' },
};

// GBFS vehicle type (form_factor + propulsion_type) -> key of vehicleTypeMap
export function typeKeyFromGbfs(vt) {
  const human = vt.propulsion_type === 'human';
  const electric = vt.propulsion_type === 'electric' || vt.propulsion_type === 'electric_assist';
  switch (vt.form_factor) {
    case 'bicycle': return human ? 'mbike' : 'ebike';
    case 'cargo_bicycle': return human ? 'cargo' : 'cargo_ebike';
    case 'scooter':
    case 'scooter_standing':
    case 'scooter_seated': return 'scooter';
    case 'moped': return electric ? 'emoped' : 'moped';
    case 'car': return electric ? 'ecar' : 'car';
    default: return null;
  }
}

// Provider logos (app icons, stored in logos/<provider_id>.png)
export const PROVIDER_LOGOS = new Set([
  '2em_cars', 'bird-basel', 'bolt_basel', 'carvelo2go', 'dott_basel', 'lime_basel', 'mobility',
  'nextbike_ch', 'pickebike_basel', 'quickrent', 'sponti', 'velospot', 'voiscooters.com',
]);

// Logos live in public/logos; BASE_URL makes this work under a GitHub Pages sub path
export const LOGO_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, '')}/logos`;

// Start view until the browser shares the real position: Bahnhof Basel SBB (Centralbahnplatz)
export const DEFAULT_LOCATION = { lat: 47.54780, lng: 7.58950 };
