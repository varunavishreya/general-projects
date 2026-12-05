import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STATE_NAME,
  getDistrictsByState,
  listIndianStates,
} from './indiaDistricts';

test('listIndianStates returns all 36 Indian States and Union Territories with Bihar default', () => {
  const states = listIndianStates();
  assert.equal(states.length, 36);
  assert.equal(DEFAULT_STATE_NAME, 'Bihar');
  const bihar = states.find((s) => s.name === 'Bihar');
  assert.ok(bihar);
  assert.equal(bihar.districtCount, 38);
});

test('getDistrictsByState returns exact verified district counts and names for Bihar, Maharashtra, and Uttar Pradesh', () => {
  const bihar = getDistrictsByState('Bihar');
  assert.ok(bihar);
  assert.equal(bihar.totalDistricts, 38);
  assert.ok(bihar.districts.includes('Patna'));
  assert.ok(bihar.districts.includes('Nalanda'));
  assert.ok(bihar.districts.includes('Muzaffarpur'));

  const mh = getDistrictsByState('Maharashtra');
  assert.ok(mh);
  assert.equal(mh.totalDistricts, 36);
  assert.ok(mh.districts.includes('Pune'));
  assert.ok(mh.districts.includes('Nagpur'));

  const up = getDistrictsByState('Uttar Pradesh');
  assert.ok(up);
  assert.equal(up.totalDistricts, 75);
  assert.ok(up.districts.includes('Lucknow'));
  assert.ok(up.districts.includes('Varanasi'));
});

test('getDistrictsByState returns null for invalid or fabricated state names', () => {
  assert.equal(getDistrictsByState('Atlantis'), null);
  assert.equal(getDistrictsByState(''), null);
});
