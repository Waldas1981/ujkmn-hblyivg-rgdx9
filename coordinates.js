(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.PinpointCoordinates = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  const DECIMAL_PAIR = /^\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*(?:[,;]|\s+)\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*$/;
  const DMS_PART = /(\d{1,3})\s*°\s*(?:(\d{1,2}(?:\.\d+)?)\s*['′])?\s*(?:(\d{1,2}(?:\.\d+)?)\s*["″])?\s*([NSEW])/giu;

  function isValidPair(lat, lon) {
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  }

  function parseDecimalPair(value) {
    const match = value.match(DECIMAL_PAIR);
    if (!match) return null;

    const lat = Number(match[1]);
    const lon = Number(match[2]);
    return isValidPair(lat, lon) ? { lat, lon, format: 'decimal' } : null;
  }

  function parseDmsPair(value) {
    const matches = Array.from(value.matchAll(DMS_PART));
    if (matches.length !== 2) return null;

    let latitude = null;
    let longitude = null;
    for (const match of matches) {
      const degrees = Number(match[1]);
      const minutes = match[2] === undefined ? 0 : Number(match[2]);
      const seconds = match[3] === undefined ? 0 : Number(match[3]);
      const direction = match[4].toUpperCase();

      if (minutes >= 60 || seconds >= 60) return null;
      const limit = direction === 'N' || direction === 'S' ? 90 : 180;
      if (degrees > limit || (degrees === limit && (minutes !== 0 || seconds !== 0))) return null;

      let value = degrees + minutes / 60 + seconds / 3600;
      if (direction === 'S' || direction === 'W') value *= -1;

      if (direction === 'N' || direction === 'S') {
        if (latitude !== null) return null;
        latitude = value;
      } else {
        if (longitude !== null) return null;
        longitude = value;
      }
    }

    if (latitude === null || longitude === null || !isValidPair(latitude, longitude)) return null;
    return { lat: latitude, lon: longitude, format: 'dms' };
  }

  function parse(value) {
    if (typeof value !== 'string' || value.trim() === '') return null;
    return parseDecimalPair(value) || parseDmsPair(value);
  }

  return Object.freeze({ parse });
});
