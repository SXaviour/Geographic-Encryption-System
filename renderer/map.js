'use strict';

function createGeoLockMap(containerId) {
  let map           = null;
  let marker        = null;
  let selectedPlace = null;
  let searchInput   = null;
  let dropdown      = null;
  let searchTimeout = null;
  const callbacks   = [];

  function notifyCallbacks(place) {
    callbacks.forEach(cb => cb(place));
  }

  function buildDisplayName(props) {
    const parts = [
      props.name,
      props.street,
      props.suburb || props.quarter || props.sublocality,
      props.city   || props.town   || props.village,
      props.state  || props.county,
      props.country,
    ].filter(Boolean);
    return [...new Set(parts)].join(', ');
  }

  function extractPlaceId(props) {
    if (props.osm_id && props.osm_type) return `${props.osm_type}${props.osm_id}`;
    if (props.osm_id) return String(props.osm_id);
    return null;
  }

  function hideDropdown() {
    if (dropdown) {
      dropdown.innerHTML = '';
      dropdown.classList.add('hidden');
    }
  }

  function showDropdown(features) {
    dropdown.innerHTML = '';

    if (!features || features.length === 0) {
      const li = document.createElement('li');
      li.className = 'geo-no-results';
      li.textContent = 'No results found — try adding a city or country';
      dropdown.appendChild(li);
      dropdown.classList.remove('hidden');
      return;
    }

    features.forEach(feature => {
      const props = feature.properties;
      const name  = buildDisplayName(props);
      const li    = document.createElement('li');
      li.className = 'geo-result-item';

      // Bold the primary name, muted for the address tail
      const primary = props.name || name;
      const tail    = name.replace(primary, '').replace(/^,\s*/, '');

      li.innerHTML = `<span class="geo-result-name">${primary}</span>${tail ? `<span class="geo-result-addr">${tail}</span>` : ''}`;
      li.addEventListener('mousedown', e => {
        e.preventDefault(); // prevent input blur before click fires
        selectPlace(feature, name);
      });
      dropdown.appendChild(li);
    });

    dropdown.classList.remove('hidden');
  }

  function selectPlace(feature, displayName) {
    const coords     = feature.geometry.coordinates; // [lon, lat]
    const latlng     = L.latLng(coords[1], coords[0]);
    const props      = feature.properties;
    const osmPlaceId = extractPlaceId(props) || `${coords[1].toFixed(6)},${coords[0].toFixed(6)}`;

    if (searchInput) searchInput.value = displayName;
    hideDropdown();

    if (marker) map.removeLayer(marker);
    marker = L.marker(latlng, {
      icon: L.divIcon({
        className: '',
        html: '<div class="geo-pin">📍</div>',
        iconAnchor: [14, 32],
      }),
    }).addTo(map);

    const popupName  = props.name || displayName.split(',')[0];
    const popupAddr  = displayName.replace(popupName, '').replace(/^,\s*/, '');
    marker.bindPopup(
      `<div class="geo-popup">
        <strong>${popupName}</strong>
        ${popupAddr ? `<span>${popupAddr}</span>` : ''}
      </div>`,
      { closeButton: false, offset: L.point(0, -28) }
    ).openPopup();

    map.setView(latlng, 16);

    selectedPlace = { placeName: displayName, osmPlaceId, displayAddress: displayName, latlng };
    notifyCallbacks(selectedPlace);
  }

  function fetchSuggestions(query) {
    fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=8`)
      .then(r => r.json())
      .then(data => showDropdown(data.features))
      .catch(() => hideDropdown());
  }

  function init(options) {
    if (map) return;

    const mapEl = document.getElementById(containerId);

    if (!options || !options.skipSearch) {
      //  Inject search box above the map 
      const wrapper = document.createElement('div');
      wrapper.className = 'geo-search-wrapper';
      wrapper.innerHTML = `
        <div class="geo-search-row">
          <svg class="geo-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input class="geo-search-input" type="text" placeholder="Search for a place — e.g. Emerald Park, Swords" autocomplete="off" spellcheck="false" />
        </div>
        <ul class="geo-dropdown hidden"></ul>
      `;
      mapEl.parentNode.insertBefore(wrapper, mapEl);

      searchInput = wrapper.querySelector('.geo-search-input');
      dropdown    = wrapper.querySelector('.geo-dropdown');

      searchInput.addEventListener('input', () => {
        clearTimeout(searchTimeout);
        const q = searchInput.value.trim();
        if (q.length < 2) { hideDropdown(); return; }
        searchTimeout = setTimeout(() => fetchSuggestions(q), 250);
      });

      searchInput.addEventListener('keydown', e => {
        if (e.key === 'Escape') { hideDropdown(); searchInput.blur(); }
      });

      document.addEventListener('click', e => {
        if (!wrapper.contains(e.target)) hideDropdown();
      });
    }

    //  Leaflet map — CartoDB Dark Matter tiles 
    map = L.map(containerId, { zoomControl: true, attributionControl: true }).setView([20, 0], 2);

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(map);
  }

  function onPlaceSelected(cb) {
    callbacks.push(cb);
  }

  function getSelectedPlace() {
    return selectedPlace;
  }

  function reset() {
    selectedPlace = null;
    if (marker && map) { map.removeLayer(marker); marker = null; }
    if (searchInput)   { searchInput.value = ''; }
    hideDropdown();
  }

  function invalidateSize() {
    if (map) map.invalidateSize();
  }

  function destroy() {
    if (map) { map.remove(); map = null; marker = null; selectedPlace = null; }
  }

  function pinPlace(feature, displayName) {
    const name = displayName || buildDisplayName(feature.properties);
    selectPlace(feature, name);
  }

  return { init, onPlaceSelected, getSelectedPlace, reset, invalidateSize, destroy, pinPlace };
}
