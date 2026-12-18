(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const form = $('#searchForm');
  if (!form) return;

  const clueInput = $('#clueInput');
  const searchButton = $('#searchButton');
  const resultsElement = $('#results');
  const resultsCount = $('#resultsCount');
  const mapPlaceholder = $('#mapPlaceholder');
  const mapFrame = $('#mapFrame');
  const selectedPlaceElement = $('#selectedPlace');
  const selectedName = $('#selectedName');
  const selectedCoords = $('#selectedCoords');
  const mapLink = $('#mapLink');
  const osmLink = $('#osmLink');
  const toast = $('#toast');
  const inputFile = $('#screenshotInput');
  const dropZone = $('#dropZone');
  const uploadPrompt = $('#uploadPrompt');
  const previewWrap = $('#previewWrap');
  const screenshotPreview = $('#screenshotPreview');
  const previewName = $('#previewName');
  const imageStatus = $('#imageStatus');
  const imageLimit = 12 * 1024 * 1024;
  const searchCache = new Map();

  let activePlace = null;
  let lastNetworkSearchAt = 0;
  let imageObjectUrl = null;
  let toastTimer = null;

  function formatCoordinates(place) {
    return `${Number(place.lat).toFixed(6)}, ${Number(place.lon).toFixed(6)}`;
  }

  function showToast(message) {
    toast.textContent = message;
    toast.setAttribute('aria-hidden', 'false');
    toast.dataset.open = 'true';
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.dataset.open = 'false';
      toast.setAttribute('aria-hidden', 'true');
    }, 2600);
  }

  function showMessage(message, kind = 'empty') {
    resultsElement.replaceChildren();
    const state = document.createElement('div');
    state.className = 'message-state';
    state.dataset.kind = kind;
    if (kind === 'loading') {
      const spinner = document.createElement('span');
      spinner.className = 'loading-dot';
      spinner.setAttribute('aria-hidden', 'true');
      state.append(spinner);
    }
    state.append(document.createTextNode(message));
    resultsElement.append(state);
  }

  function resultTitle(place) {
    if (place.isCoordinate) return 'Coordinates you entered';
    if (place.name && place.name.trim()) return place.name.trim();
    return (place.display_name || 'Unnamed place').split(',')[0].trim();
  }

  function resultSubtitle(place) {
    if (place.isCoordinate) return 'Exact coordinate pair · parsed in your browser';
    const parts = (place.display_name || '').split(',').map((part) => part.trim()).filter(Boolean);
    if (parts.length > 1) return parts.slice(1, 4).join(', ');
    return place.type ? `OpenStreetMap place · ${place.type}` : 'OpenStreetMap result';
  }

  function renderResults(places) {
    resultsElement.replaceChildren();
    const fragment = document.createDocumentFragment();

    places.forEach((place, index) => {
      const article = document.createElement('article');
      article.className = 'place-result';
      article.dataset.selected = String(activePlace === place);

      const button = document.createElement('button');
      button.className = 'place-select';
      button.type = 'button';
      button.setAttribute('aria-pressed', String(activePlace === place));
      button.setAttribute('aria-label', `Show ${resultTitle(place)} on the map`);

      const number = document.createElement('span');
      number.className = 'place-index';
      number.setAttribute('aria-hidden', 'true');
      number.textContent = String(index + 1).padStart(2, '0');

      const description = document.createElement('span');
      description.className = 'place-copy';
      const title = document.createElement('strong');
      title.textContent = resultTitle(place);
      const subtitle = document.createElement('span');
      subtitle.textContent = resultSubtitle(place);
      description.append(title, subtitle);

      const coords = document.createElement('span');
      coords.className = 'place-coordinate';
      coords.textContent = formatCoordinates(place);

      button.append(number, description, coords);
      button.addEventListener('click', () => selectPlace(place));
      article.append(button);
      fragment.append(article);
    });

    resultsElement.append(fragment);
    resultsCount.textContent = `${places.length} ${places.length === 1 ? 'match' : 'matches'}`;
  }

  function buildMapBounds(place, lat, lon) {
    const fallback = 0.018;
    const raw = Array.isArray(place.boundingbox) ? place.boundingbox.map(Number) : [];
    let south = lat - fallback;
    let north = lat + fallback;
    let west = lon - fallback;
    let east = lon + fallback;

    if (raw.length === 4 && raw.every(Number.isFinite)) {
      const [boxSouth, boxNorth, boxWest, boxEast] = raw;
      const height = boxNorth - boxSouth;
      const width = boxEast - boxWest;
      if (height > 0 && width > 0 && height < 1 && width < 1) {
        const padLat = Math.max(height * 0.18, 0.002);
        const padLon = Math.max(width * 0.18, 0.002);
        south = boxSouth - padLat;
        north = boxNorth + padLat;
        west = boxWest - padLon;
        east = boxEast + padLon;
      }
    }

    south = Math.max(-89.99, Math.min(89.99, south));
    north = Math.max(-89.99, Math.min(89.99, north));
    west = Math.max(-179.99, Math.min(179.99, west));
    east = Math.max(-179.99, Math.min(179.99, east));
    return [west, south, east, north].map((point) => point.toFixed(6)).join(',');
  }

  function selectPlace(place) {
    activePlace = place;
    renderResults(currentPlaces);

    const lat = Number(place.lat);
    const lon = Number(place.lon);
    const coordinates = formatCoordinates(place);
    const title = resultTitle(place);
    const mapQuery = `${lat},${lon}`;
    const embed = new URL('https://www.openstreetmap.org/export/embed.html');
    embed.searchParams.set('bbox', buildMapBounds(place, lat, lon));
    embed.searchParams.set('layer', 'mapnik');
    embed.searchParams.set('marker', mapQuery);

    mapFrame.src = embed.toString();
    mapFrame.title = `OpenStreetMap preview for ${title}`;
    mapFrame.hidden = false;
    mapPlaceholder.hidden = true;
    selectedPlaceElement.hidden = false;
    selectedName.textContent = title;
    selectedCoords.textContent = coordinates;

    const osm = new URL('https://www.openstreetmap.org/');
    osm.searchParams.set('mlat', String(lat));
    osm.searchParams.set('mlon', String(lon));
    osm.hash = `map=16/${lat}/${lon}`;
    osmLink.href = osm.toString();
    mapLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;
  }

  let currentPlaces = [];

  async function lookupPlaces(query) {
    const cacheKey = query.toLocaleLowerCase();
    if (searchCache.has(cacheKey)) return searchCache.get(cacheKey);

    // Nominatim asks public clients to stay at or below one request per second.
    const wait = Math.max(0, 1100 - (Date.now() - lastNetworkSearchAt));
    if (wait > 0) {
      resultsCount.textContent = 'One moment…';
      await new Promise((resolve) => window.setTimeout(resolve, wait));
    }

    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('limit', '5');
    url.searchParams.set('q', query);
    lastNetworkSearchAt = Date.now();

    const response = await fetch(url.toString(), {
      headers: { 'Accept-Language': 'en' }
    });
    if (!response.ok) {
      const error = new Error('Location search did not respond. Please try again.');
      error.status = response.status;
      throw error;
    }

    const records = await response.json();
    const places = Array.isArray(records) ? records.filter((place) => {
      return Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lon));
    }) : [];
    searchCache.set(cacheKey, places);
    return places;
  }

  function makeCoordinateResult(coordinates) {
    return {
      lat: coordinates.lat,
      lon: coordinates.lon,
      name: 'Coordinates you entered',
      display_name: 'Exact coordinate pair',
      type: coordinates.format === 'dms' ? 'DMS coordinates' : 'Decimal coordinates',
      isCoordinate: true
    };
  }

  function resetMap() {
    mapPlaceholder.hidden = false;
    mapFrame.hidden = true;
    selectedPlaceElement.hidden = true;
  }

  async function search(query) {
    const trimmed = query.trim();
    if (!trimmed) {
      currentPlaces = [];
      activePlace = null;
      resetMap();
      resultsCount.textContent = 'Ready when you are';
      showMessage('Type a place clue or coordinate pair to get started.');
      clueInput.focus();
      return;
    }

    const parsed = window.PinpointCoordinates && window.PinpointCoordinates.parse(trimmed);
    if (parsed) {
      const coordinateResult = makeCoordinateResult(parsed);
      currentPlaces = [coordinateResult];
      activePlace = coordinateResult;
      renderResults(currentPlaces);
      selectPlace(coordinateResult);
      return;
    }

    currentPlaces = [];
    activePlace = null;
    resetMap();
    searchButton.disabled = true;
    searchButton.setAttribute('aria-busy', 'true');
    resultsCount.textContent = 'Searching…';
    showMessage('Looking up that clue on OpenStreetMap…', 'loading');

    try {
      const places = await lookupPlaces(trimmed);
      currentPlaces = places;
      if (places.length === 0) {
        activePlace = null;
        resultsCount.textContent = 'No matches';
        showMessage('No places found for that wording. Try a shorter name, nearby town, or country.', 'empty');
        mapPlaceholder.hidden = false;
        mapFrame.hidden = true;
        selectedPlaceElement.hidden = true;
        return;
      }
      activePlace = places[0];
      renderResults(places);
      selectPlace(places[0]);
    } catch (error) {
      resultsCount.textContent = 'Search unavailable';
      const message = error && error.status === 429
        ? 'The public map search is busy. Wait a moment, then try again.'
        : 'Could not reach place search. Check your connection; coordinate pairs still work offline.';
      showMessage(message, 'error');
    } finally {
      searchButton.disabled = false;
      searchButton.removeAttribute('aria-busy');
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    search(clueInput.value);
  });

  document.querySelectorAll('[data-example]').forEach((button) => {
    button.addEventListener('click', () => {
      clueInput.value = button.dataset.example || '';
      clueInput.focus();
    });
  });

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const temporary = document.createElement('textarea');
        temporary.value = text;
        temporary.setAttribute('readonly', '');
        temporary.style.position = 'fixed';
        temporary.style.opacity = '0';
        document.body.append(temporary);
        temporary.select();
        const copied = document.execCommand('copy');
        temporary.remove();
        if (!copied) throw new Error('Clipboard access unavailable');
      }
      showToast(`Copied ${text}`);
    } catch (error) {
      showToast('Could not copy automatically. Select the coordinates and copy them manually.');
    }
  }

  $('#copyCoords').addEventListener('click', () => {
    if (activePlace) copyText(formatCoordinates(activePlace));
  });

  function clearImage() {
    if (imageObjectUrl) URL.revokeObjectURL(imageObjectUrl);
    imageObjectUrl = null;
    screenshotPreview.removeAttribute('src');
    previewName.textContent = '';
    inputFile.value = '';
    previewWrap.hidden = true;
    uploadPrompt.hidden = false;
    imageStatus.innerHTML = '<svg viewBox="0 0 18 18" aria-hidden="true"><rect x="3.2" y="7.4" width="11.6" height="8.1" rx="1.7" fill="none" stroke="currentColor" stroke-width="1.25"/><path d="M5.7 7.4V5.7a3.3 3.3 0 0 1 6.6 0v1.7" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg> Your image is previewed locally; it is not uploaded or OCR-scanned.';
  }

  function showImage(file) {
    if (!file) return;
    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      showToast('Choose a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > imageLimit) {
      showToast('That image is over 12 MB. Choose a smaller screenshot.');
      return;
    }

    if (imageObjectUrl) URL.revokeObjectURL(imageObjectUrl);
    imageObjectUrl = URL.createObjectURL(file);
    screenshotPreview.src = imageObjectUrl;
    screenshotPreview.alt = `Local preview of ${file.name}`;
    previewName.textContent = file.name;
    uploadPrompt.hidden = true;
    previewWrap.hidden = false;
    imageStatus.innerHTML = '<svg viewBox="0 0 18 18" aria-hidden="true"><rect x="3.2" y="7.4" width="11.6" height="8.1" rx="1.7" fill="none" stroke="currentColor" stroke-width="1.25"/><path d="M5.7 7.4V5.7a3.3 3.3 0 0 1 6.6 0v1.7" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg> Image preview is local only; it is not uploaded or OCR-scanned.';
  }

  $('#chooseFile').addEventListener('click', () => inputFile.click());
  $('#clearImage').addEventListener('click', clearImage);
  inputFile.addEventListener('change', () => showImage(inputFile.files && inputFile.files[0]));

  dropZone.addEventListener('click', (event) => {
    if (!event.target.closest('button') && event.target !== inputFile) inputFile.click();
  });
  dropZone.addEventListener('keydown', (event) => {
    if ((event.key === 'Enter' || event.key === ' ') && !previewWrap.hidden) {
      event.preventDefault();
      inputFile.click();
    }
  });
  ['dragenter', 'dragover'].forEach((eventName) => {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropZone.classList.add('drop-active');
    });
  });
  ['dragleave', 'dragend', 'drop'].forEach((eventName) => {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropZone.classList.remove('drop-active');
    });
  });
  dropZone.addEventListener('drop', (event) => {
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    showImage(file);
  });

  window.addEventListener('beforeunload', () => {
    if (imageObjectUrl) URL.revokeObjectURL(imageObjectUrl);
  });
})();
