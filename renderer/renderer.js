// Saviour Uforo Akpan -3092813
'use strict';

//  State 
let encryptState = { filePath: null, selectedPlace: null };
let decryptState = { filePath: null, isValidEncryptedFile: false, selectedPlace: null };

let encryptMap = null;
let decryptMap = null;

//  Helpers 
function $(id) { return document.getElementById(id); }

function setStatus(msg) {
  const el = $('status-bar-text');
  if (el) el.textContent = msg;
}

function showLoading(message = 'PROCESSING...') {
  let overlay = $('loading-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'loading-overlay';
    overlay.innerHTML = `<div class="spinner"></div><p id="loading-text"></p>`;
    document.body.appendChild(overlay);
  }
  overlay.querySelector('#loading-text').textContent = message;
  overlay.classList.add('visible');
}

function hideLoading() {
  const overlay = $('loading-overlay');
  if (overlay) overlay.classList.remove('visible');
}

function showResult(bannerId, message, isSuccess) {
  const el = $(bannerId);
  el.textContent = message;
  el.className = `result-banner ${isSuccess ? 'success' : 'error'}`;
}

function hideResult(bannerId) {
  $(bannerId).className = 'result-banner hidden';
}

function formatTimestamp(iso) {
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
}

function randomSaltDisplay() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0').toUpperCase());
}

function formatCoords(lat, lon) {
  const latStr = `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}`;
  const lonStr = `${Math.abs(lon).toFixed(4)}° ${lon >= 0 ? 'E' : 'W'}`;
  return `${latStr}, ${lonStr}`;
}

//  Tab switching 
function initTabs() {
  document.querySelectorAll('.tab-btn, .nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;

      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(s => {
        s.classList.remove('active');
        s.classList.add('hidden');
      });

      document.querySelectorAll(`[data-tab="${tab}"]`).forEach(b => b.classList.add('active'));
      const section = $(`tab-${tab}`);
      section.classList.remove('hidden');
      section.classList.add('active');

      if (tab === 'log') loadLog();

      // Leaflet needs invalidateSize after becoming visible
      if (tab === 'encrypt') setTimeout(() => encryptMap && encryptMap.invalidateSize(), 50);
      if (tab === 'decrypt') setTimeout(() => decryptMap && decryptMap.invalidateSize(), 50);
    });
  });
}

//  Shared search helpers 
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

function makeDropdown(features, dropdownEl, onSelect) {
  dropdownEl.innerHTML = '';

  if (!features || features.length === 0) {
    const li = document.createElement('li');
    li.className = 'geo-no-results';
    li.textContent = 'No results found — try adding a city or country';
    dropdownEl.appendChild(li);
    dropdownEl.classList.remove('hidden');
    return;
  }

  features.forEach(feature => {
    const props   = feature.properties;
    const name    = buildDisplayName(props);
    const primary = props.name || name;
    const tail    = name.replace(primary, '').replace(/^,\s*/, '');

    const li = document.createElement('li');
    li.className = 'geo-result-item';
    li.innerHTML = `<span class="geo-result-name">${primary}</span>${tail ? `<span class="geo-result-addr">${tail}</span>` : ''}`;
    li.addEventListener('mousedown', e => { e.preventDefault(); onSelect(feature, name); });
    dropdownEl.appendChild(li);
  });

  dropdownEl.classList.remove('hidden');
}

//  Encrypt: left-panel search 
function hideEncryptDropdown() {
  const dd = $('encrypt-search-dropdown');
  if (dd) { dd.innerHTML = ''; dd.classList.add('hidden'); }
}

function selectEncryptPlace(feature, displayName) {
  $('encrypt-search-input').value = displayName;
  $('encrypt-search-clear').classList.remove('hidden');
  hideEncryptDropdown();
  if (encryptMap) encryptMap.pinPlace(feature, displayName);
}

function initEncryptSearch() {
  const input    = $('encrypt-search-input');
  const clearBtn = $('encrypt-search-clear');
  let searchTimeout = null;

  input.addEventListener('input', () => {
    clearTimeout(searchTimeout);
    const q = input.value.trim();
    clearBtn.classList.toggle('hidden', q.length === 0);
    if (q.length < 2) { hideEncryptDropdown(); return; }
    searchTimeout = setTimeout(() => {
      fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8`)
        .then(r => r.json())
        .then(data => makeDropdown(data.features, $('encrypt-search-dropdown'), selectEncryptPlace))
        .catch(() => hideEncryptDropdown());
    }, 250);
  });

  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') { hideEncryptDropdown(); input.blur(); }
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    clearBtn.classList.add('hidden');
    hideEncryptDropdown();
    $('encrypt-place-card').classList.add('hidden');
    encryptState.selectedPlace = null;
    $('preview-status').innerHTML = '<span class="status-waiting">&#9679; Waiting for location...</span>';
    $('encrypt-key-info').classList.add('hidden');
    $('encrypt-ready-msg').classList.add('hidden');
    $('encrypt-pinned-badge').classList.add('hidden');
    if (encryptMap) encryptMap.reset();
    updateEncryptButton();
  });

  document.addEventListener('click', e => {
    const wrapper = $('encrypt-search-wrapper');
    if (wrapper && !wrapper.contains(e.target)) hideEncryptDropdown();
  });
}

//  Decrypt: left-panel search 
function hideDecryptDropdown() {
  const dd = $('decrypt-search-dropdown');
  if (dd) { dd.innerHTML = ''; dd.classList.add('hidden'); }
}

function selectDecryptPlace(feature, displayName) {
  $('decrypt-search-input').value = displayName;
  $('decrypt-search-clear').classList.remove('hidden');
  hideDecryptDropdown();
  if (decryptMap) decryptMap.pinPlace(feature, displayName);
}

function initDecryptSearch() {
  const input    = $('decrypt-search-input');
  const clearBtn = $('decrypt-search-clear');
  let searchTimeout = null;

  input.addEventListener('input', () => {
    clearTimeout(searchTimeout);
    const q = input.value.trim();
    clearBtn.classList.toggle('hidden', q.length === 0);
    if (q.length < 2) { hideDecryptDropdown(); return; }
    searchTimeout = setTimeout(() => {
      fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8`)
        .then(r => r.json())
        .then(data => makeDropdown(data.features, $('decrypt-search-dropdown'), selectDecryptPlace))
        .catch(() => hideDecryptDropdown());
    }, 250);
  });

  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') { hideDecryptDropdown(); input.blur(); }
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    clearBtn.classList.add('hidden');
    hideDecryptDropdown();
    $('decrypt-place-card').classList.add('hidden');
    decryptState.selectedPlace = null;
    $('decrypt-pinned-badge').classList.add('hidden');
    if (decryptMap) decryptMap.reset();
    updateDecryptButton();
  });

  document.addEventListener('click', e => {
    const wrapper = $('decrypt-search-wrapper');
    if (wrapper && !wrapper.contains(e.target)) hideDecryptDropdown();
  });
}

//  Button state 
function updateEncryptButton() {
  $('encrypt-btn').disabled = !(encryptState.filePath && encryptState.selectedPlace);
}

function updateDecryptButton() {
  $('decrypt-btn').disabled = !(
    decryptState.filePath &&
    decryptState.isValidEncryptedFile &&
    decryptState.selectedPlace
  );
}

//  Encrypt: file selection 
async function handleEncryptSelectFile() {
  const result = await window.geolock.openFileDialog();
  if (!result.filePath) return;

  encryptState.filePath = result.filePath;
  encryptState.selectedPlace = null;

  const fname = result.filePath.split(/[\\/]/).pop();
  $('encrypt-file-name').textContent = fname;
  $('encrypt-file-path').textContent = result.filePath;
  $('encrypt-file-path').title       = result.filePath;

  hideResult('encrypt-result');
  $('preview-status').innerHTML = '<span class="status-waiting">&#9679; Waiting for location...</span>';
  $('encrypt-key-info').classList.add('hidden');
  $('encrypt-ready-msg').classList.add('hidden');
  $('encrypt-pinned-badge').classList.add('hidden');
  $('encrypt-place-card').classList.add('hidden');

  $('encrypt-search-section').classList.remove('hidden');
  $('encrypt-search-input').value = '';
  $('encrypt-search-clear').classList.add('hidden');
  hideEncryptDropdown();
  if (encryptMap) encryptMap.reset();

  setTimeout(() => encryptMap && encryptMap.invalidateSize(), 200);
  setStatus(`File selected: ${fname}. Now search for a location to use as your encryption key.`);
  updateEncryptButton();
}

//  Decrypt: file selection 
async function handleDecryptSelectFile() {
  const result = await window.geolock.openFileDialog();
  if (!result.filePath) return;

  decryptState.filePath = null;
  decryptState.isValidEncryptedFile = false;
  decryptState.selectedPlace = null;

  hideResult('decrypt-result');
  $('decrypt-place-card').classList.add('hidden');
  $('decrypt-search-section').classList.add('hidden');
  $('decrypt-pinned-badge').classList.add('hidden');

  const fname = result.filePath.split(/[\\/]/).pop();
  $('decrypt-file-name').textContent = fname;
  $('decrypt-file-path').textContent = result.filePath;
  $('decrypt-file-path').title       = result.filePath;

  const statusPill = $('decrypt-header-status');
  const check = await window.geolock.checkHeader(result.filePath);

  if (check.error || !check.isEncrypted) {
    statusPill.textContent = '✕ Not a GeoLock encrypted file';
    statusPill.className   = 'status-pill invalid';
    setStatus(`Error: "${fname}" is not a GeoLock encrypted file.`);
    updateDecryptButton();
    return;
  }

  decryptState.filePath = result.filePath;
  decryptState.isValidEncryptedFile = true;

  statusPill.textContent = '✓ GeoLock encrypted file detected';
  statusPill.className   = 'status-pill valid';

  $('decrypt-search-section').classList.remove('hidden');
  $('decrypt-search-input').value = '';
  $('decrypt-search-clear').classList.add('hidden');
  hideDecryptDropdown();
  if (decryptMap) decryptMap.reset();

  setTimeout(() => decryptMap && decryptMap.invalidateSize(), 200);
  setStatus(`Encrypted file loaded: ${fname}. Search for the location used during encryption.`);
  updateDecryptButton();
}

//  Encrypt action 
async function handleEncrypt() {
  const { filePath, selectedPlace } = encryptState;
  if (!filePath || !selectedPlace) return;

  $('encrypt-btn').disabled = true;
  hideResult('encrypt-result');
  showLoading('ENCRYPTING...');
  setStatus('Encrypting file...');

  const res = await window.geolock.encryptFile(
    filePath, selectedPlace.placeName, selectedPlace.osmPlaceId
  );

  hideLoading();

  if (res.success) {
    showResult('encrypt-result',
      `✓ File encrypted successfully. Use "${res.placeName.split(',')[0]}" to decrypt.`, true);
    encryptState = { filePath: null, selectedPlace: null };
    $('encrypt-file-name').textContent = 'No file selected';
    $('encrypt-file-path').textContent = '';
    $('encrypt-search-section').classList.add('hidden');
    $('encrypt-place-card').classList.add('hidden');
    $('encrypt-search-input').value = '';
    $('encrypt-search-clear').classList.add('hidden');
    $('encrypt-key-info').classList.add('hidden');
    $('encrypt-ready-msg').classList.add('hidden');
    $('encrypt-pinned-badge').classList.add('hidden');
    $('preview-status').innerHTML = '<span class="status-waiting">&#9679; Waiting for location...</span>';
    if (encryptMap) encryptMap.reset();
    setStatus('Encryption complete. File secured successfully.');
  } else {
    showResult('encrypt-result', `✕ ${res.error}`, false);
    $('encrypt-btn').disabled = false;
    setStatus(`Encryption failed: ${res.error}`);
  }
}

//  Decrypt action 
async function handleDecrypt() {
  const { filePath, selectedPlace } = decryptState;
  if (!filePath || !selectedPlace) return;

  $('decrypt-btn').disabled = true;
  hideResult('decrypt-result');
  showLoading('DECRYPTING...');
  setStatus('Decrypting file...');

  const res = await window.geolock.decryptFile(
    filePath, selectedPlace.placeName, selectedPlace.osmPlaceId
  );

  hideLoading();

  if (res.success) {
    showResult('decrypt-result', '✓ File decrypted successfully. Original file restored.', true);
    decryptState = { filePath: null, isValidEncryptedFile: false, selectedPlace: null };
    $('decrypt-file-name').textContent = 'No file selected';
    $('decrypt-file-path').textContent = '';
    $('decrypt-header-status').className = 'status-pill hidden';
    $('decrypt-search-section').classList.add('hidden');
    $('decrypt-place-card').classList.add('hidden');
    $('decrypt-search-input').value = '';
    $('decrypt-search-clear').classList.add('hidden');
    $('decrypt-pinned-badge').classList.add('hidden');
    if (decryptMap) decryptMap.reset();
    setStatus('Decryption complete. File restored successfully.');
  } else {
    showResult('decrypt-result', `✕ ${res.error}`, false);
    $('decrypt-btn').disabled = false;
    setStatus(`Decryption failed: ${res.error}`);
  }
}

//  Log 
async function loadLog() {
  const { entries } = await window.geolock.readLog();
  const tbody   = $('log-tbody');
  const empty   = $('log-empty');
  const wrapper = $('log-table-wrapper');

  tbody.innerHTML = '';

  if (!entries || entries.length === 0) {
    empty.classList.remove('hidden');
    wrapper.classList.add('hidden');
    return;
  }

  empty.classList.add('hidden');
  wrapper.classList.remove('hidden');

  entries.forEach(entry => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="log-timestamp">${formatTimestamp(entry.timestamp)}</td>
      <td>${entry.fileName}</td>
      <td class="log-path" title="${entry.filePath}">${entry.filePath}</td>
    `;
    tbody.appendChild(tr);
  });
}

//  Boot 
document.addEventListener('DOMContentLoaded', () => {
  initTabs();
  initEncryptSearch();
  initDecryptSearch();

  $('btn-minimize').addEventListener('click', () => window.geolock.minimize());
  $('btn-maximize').addEventListener('click', () => window.geolock.maximize());
  $('btn-close').addEventListener('click',    () => window.geolock.close());

  $('encrypt-select-btn').addEventListener('click', handleEncryptSelectFile);
  $('decrypt-select-btn').addEventListener('click', handleDecryptSelectFile);
  $('encrypt-btn').addEventListener('click', handleEncrypt);
  $('decrypt-btn').addEventListener('click', handleDecrypt);
  $('log-refresh-btn').addEventListener('click', loadLog);

  // Init encrypt right-panel map 
  encryptMap = createGeoLockMap('encrypt-map-right');
  encryptMap.init({ skipSearch: true });
  encryptMap.onPlaceSelected(place => {
    encryptState.selectedPlace = place;

    const coords = place.latlng ? formatCoords(place.latlng.lat, place.latlng.lng) : '';
    $('lc-name').textContent    = place.placeName;
    $('lc-address').textContent = place.displayAddress;
    $('lc-coords').textContent  = coords;
    $('lc-placeid').textContent = `Place ID: ${place.osmPlaceId}`;
    $('encrypt-place-card').classList.remove('hidden');

    $('ki-place-id').textContent  = place.osmPlaceId;
    $('ki-pinned-at').textContent = new Date().toLocaleTimeString();
    $('encrypt-pinned-badge').classList.remove('hidden');
    $('encrypt-key-info').classList.remove('hidden');
    $('encrypt-ready-msg').classList.remove('hidden');

    $('ki-salt').innerHTML = randomSaltDisplay().map(b => `<span>${b}</span>`).join('');
    $('preview-status').innerHTML = '<span class="status-ready">&#9679; Ready to encrypt</span>';

    setStatus(`Location pinned: ${place.placeName.split(',')[0]}. Click ENCRYPT FILE to proceed.`);
    updateEncryptButton();
  });

  // Init decrypt right-panel map 
  decryptMap = createGeoLockMap('decrypt-map-right');
  decryptMap.init({ skipSearch: true });
  decryptMap.onPlaceSelected(place => {
    decryptState.selectedPlace = place;

    const coords = place.latlng ? formatCoords(place.latlng.lat, place.latlng.lng) : '';
    $('decrypt-lc-name').textContent    = place.placeName;
    $('decrypt-lc-address').textContent = place.displayAddress;
    $('decrypt-lc-coords').textContent  = coords;
    $('decrypt-lc-placeid').textContent = `Place ID: ${place.osmPlaceId}`;
    $('decrypt-place-card').classList.remove('hidden');
    $('decrypt-pinned-badge').classList.remove('hidden');

    setStatus(`Location selected: ${place.placeName.split(',')[0]}. Click DECRYPT FILE to proceed.`);
    updateDecryptButton();
  });

  setStatus('Ready. Select a file to begin encryption.');
});
