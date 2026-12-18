const test = require('node:test');
const assert = require('node:assert/strict');
const { parse } = require('../coordinates.js');

test('parses signed decimal latitude and longitude', () => {
  assert.deepEqual(parse('35.6595, 139.7005'), {
    lat: 35.6595,
    lon: 139.7005,
    format: 'decimal'
  });
  assert.deepEqual(parse('-34.6037; -58.3816'), {
    lat: -34.6037,
    lon: -58.3816,
    format: 'decimal'
  });
});

test('accepts decimal coordinates separated by whitespace', () => {
  assert.deepEqual(parse('51.5074 -0.1278'), {
    lat: 51.5074,
    lon: -0.1278,
    format: 'decimal'
  });
});

test('accepts valid latitude and longitude boundaries', () => {
  assert.deepEqual(parse('-90, 180'), { lat: -90, lon: 180, format: 'decimal' });
  assert.deepEqual(parse('90, -180'), { lat: 90, lon: -180, format: 'decimal' });
});

test('rejects decimal values outside geographic bounds', () => {
  assert.equal(parse('90.0001, 0'), null);
  assert.equal(parse('0, -180.01'), null);
});

test('parses degrees, minutes, and seconds with hemisphere letters', () => {
  const result = parse('51° 30\' 26\" N, 0° 7\' 39\" W');
  assert.equal(result.format, 'dms');
  assert.ok(Math.abs(result.lat - 51.5072222222) < 1e-9);
  assert.ok(Math.abs(result.lon - -0.1275) < 1e-9);
});

test('assigns DMS coordinates by hemisphere even when longitude comes first', () => {
  const result = parse('73° 59\' 0\" W 40° 45\' 0\" N');
  assert.equal(result.format, 'dms');
  assert.equal(result.lat, 40.75);
  assert.equal(result.lon, -73.98333333333333);
});

test('parses negative and positive cardinal hemispheres', () => {
  const result = parse('12° 30\' S, 44° 15\' E');
  assert.equal(result.lat, -12.5);
  assert.equal(result.lon, 44.25);
});

test('rejects invalid DMS minutes, seconds, and duplicate directions', () => {
  assert.equal(parse('51° 60\' N, 0° 0\' W'), null);
  assert.equal(parse('51° 2\' 60\" N, 0° 0\' W'), null);
  assert.equal(parse('51° N, 50° S'), null);
  assert.equal(parse('91° N, 0° E'), null);
});

test('returns null for incomplete or non-coordinate input', () => {
  assert.equal(parse(''), null);
  assert.equal(parse('Tokyo, Japan'), null);
  assert.equal(parse('51.5074'), null);
  assert.equal(parse(null), null);
});
