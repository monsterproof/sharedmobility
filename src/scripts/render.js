// HTML snippets for markers, popups and the list
import { PROVIDERS, PROVIDER_LOGOS, LOGO_BASE, APP_OVERRIDES, PLATFORM, vehicleTypeMap } from './config.js';
import { typeSummary } from './data.js';

export function providerLogo(provider) {
  return PROVIDER_LOGOS.has(provider) ? `${LOGO_BASE}/${provider}.png` : null;
}

// Content of a marker or list icon: provider logo with a small type badge, emoji as fallback
export function iconContent(item) {
  const logo = providerLogo(item.provider);
  if (!logo) return item.typeInfo.emoji;
  return `<img class="provider-logo" src="${logo}" alt="${escapeHtml(item.providerName)}">` +
    `<span class="type-badge">${item.typeInfo.emoji}</span>`;
}

// Small logo in front of a provider name (popups)
export function inlineLogo(item) {
  const logo = providerLogo(item.provider);
  return logo ? `<img class="inline-logo" src="${logo}" alt="">` : item.typeInfo.emoji;
}

// Link into the provider's app: deep link to the vehicle/station if the provider has one,
// otherwise open the app. Without a working app link: the website (plus the store page).
// On a computer: the provider's website.
export function appLink(item) {
  const provider = PROVIDERS.find(p => p.id === item.provider) || {};
  const override = APP_OVERRIDES[item.provider] || {};
  const own = item.rentalUris || {};
  const name = provider.name || 'Anbieter';
  const website = own.web || provider.website || override.web;

  if (PLATFORM === 'web') {
    return website ? { href: website, label: `${name}-Website`, isApp: false, store: null } : null;
  }

  const apps = provider.apps?.[PLATFORM];
  const store = apps?.store_uri || override.store?.[PLATFORM] || null;
  const appHref = 'app' in override
    ? (override.app ? override.app(item) : null)
    : (own[PLATFORM] || apps?.discovery_uri);

  if (appHref) return { href: appHref, label: `In ${name} öffnen`, isApp: true, store };
  if (website) return { href: website, label: `${name}-Website`, isApp: false, store };
  if (store) return { href: store, label: `${name}-App laden`, isApp: false, store: null };
  return null;
}

// App links (pickebike://, bolt://) open in the same tab, web links in a new one
export function linkTarget(href) {
  return /^https?:/.test(href) ? ' target="_blank" rel="noopener"' : '';
}

export function appButton(item) {
  const link = appLink(item);
  if (!link) return '';
  let html = `<a class="app-link" href="${escapeHtml(link.href)}"${linkTarget(link.href)}>${escapeHtml(link.label)}</a>`;
  if (link.store && link.store !== link.href) {
    html += ` <a class="store-link" href="${escapeHtml(link.store)}" target="_blank" rel="noopener">App laden</a>`;
  }
  return `<div class="popup-actions">${html}</div>`;
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function formatDistance(d) {
  return d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`;
}

// Marker for a station: square, with vehicle count and docked vehicles incl. range
export function stationMarkerSpec(st) {
  const html = `
      <div class="vehicle-marker station-marker ${providerLogo(st.provider) ? 'has-logo' : ''}" style="background: ${st.typeInfo.color}; border-color: ${st.typeInfo.color}">
        ${iconContent(st)}
        <div class="marker-count">${st.count}</div>
      </div>`;

  let popup = `<div class="popup-content">
    <h3>Station ${escapeHtml(st.stationName)}</h3>
    <p>${inlineLogo(st)} ${st.providerName} · ${formatDistance(st.distance)} entfernt</p>
    <p style="margin-bottom: 0.5rem">${st.typeCounts ? typeSummary(st.typeCounts) : `${st.count} Fahrzeuge verfügbar`}</p>`;

  const docked = st.docked.filter(v => v.available)
    .sort((a, b) => (b.rangeMeters || 0) - (a.rangeMeters || 0));
  if (docked.length > 0) {
    popup += '<div class="popup-vehicle-list">';
    docked.forEach(v => {
      popup += `
        <div class="popup-vehicle-item">
          <span>${v.typeInfo.emoji} ${v.typeInfo.label}</span>
          ${v.rangeKm ? `<span class="range-info">${v.rangeKm} km</span>` : ''}
        </div>`;
    });
    popup += '</div>';
  }
  if (!st.renting) popup += '<p style="color: var(--bad)">Station vermietet zurzeit nicht</p>';
  popup += appButton(st) + '</div>';

  return { key: st.id, lat: st.lat, lng: st.lng, html, popup, ids: [st.id] };
}

// Marker for one or more single vehicles at (almost) the same spot
export function vehicleGroupMarkerSpec(key, vehicles) {
  const first = vehicles[0];
  const count = vehicles.length;

  // Dominant type decides colour and logo
  const typeCounts = {};
  vehicles.forEach(v => {
    typeCounts[v.typeInfo.filter] = (typeCounts[v.typeInfo.filter] || 0) + 1;
  });
  const dominantType = Object.entries(typeCounts).sort((a, b) => b[1] - a[1])[0][0];
  const main = vehicles.find(v => v.typeInfo.filter === dominantType) || first;

  const html = `
        <div class="vehicle-marker ${providerLogo(main.provider) ? 'has-logo' : ''}" style="background: ${main.typeInfo.color}; border-color: ${main.typeInfo.color}">
          ${iconContent(main)}
          ${count > 1 ? `<div class="marker-count">${count}</div>` : ''}
        </div>`;

  let popup = '<div class="popup-content">';
  if (count > 1) {
    const summary = Object.entries(typeCounts).map(([type, cnt]) => {
      const t = Object.values(vehicleTypeMap).find(x => x.filter === type);
      return `${cnt}x ${t.emoji} ${t.label}`;
    });
    popup += `<h3>${count} Fahrzeuge</h3>
      <p style="margin-bottom: 0.5rem">${summary.join(', ')}</p>
      <div class="popup-vehicle-list">`;
    vehicles.forEach(v => {
      popup += `
          <div class="popup-vehicle-item ${!v.available ? 'unavailable' : ''}">
            <span>${inlineLogo(v)} ${v.typeInfo.emoji} ${v.providerName}</span>
            ${v.rangeKm ? `<span class="range-info">${v.rangeKm} km</span>` : ''}
            ${!v.available ? '<span style="color: var(--bad); font-size: 0.7rem">nicht verfügbar</span>' : ''}
            ${(() => { const l = appLink(v); return l ? `<a class="row-link" href="${escapeHtml(l.href)}"${linkTarget(l.href)}>${l.isApp ? 'App' : 'Web'} →</a>` : ''; })()}
          </div>`;
    });
    popup += '</div>';
  } else {
    popup += `
          <h3>${inlineLogo(first)} ${first.providerName}</h3>
          <p>${first.typeInfo.label} · ${formatDistance(first.distance)} entfernt</p>
          ${first.rangeKm ? `<p class="range-info">Reichweite ${first.rangeKm} km</p>` : ''}
          <p>ID: ${escapeHtml(first.bikeId)}</p>
          ${!first.available ? '<p style="color: var(--bad)">Nicht verfügbar</p>' : ''}
          ${appButton(first)}`;
  }
  popup += '</div>';

  return { key: 'g:' + key, lat: first.lat, lng: first.lng, html, popup, ids: vehicles.map(v => v.id) };
}
