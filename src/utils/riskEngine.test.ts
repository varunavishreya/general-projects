import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeAcousticSpectrum,
  calculateRiskScore,
  estimateSavings,
  getPreventiveChecklist,
} from './riskEngine';
import type { IncidentRecord } from '../types';

test('calculateRiskScore returns Safe when room is dry and quiet', () => {
  const result = calculateRiskScore({
    crop: 'Wheat',
    humidityPct: 54,
    tempC: 24,
    burstCount: 0,
    isNightWindow: false,
    pirMotionDetected: false,
    photoRiskLevel: null,
  });

  assert.equal(result.level, 'Safe');
  assert.ok(result.score < 35);
  assert.equal(result.rodentStatus, 'Quiet');
  assert.equal(result.spoilageRisk, 'Low');
});

test('calculateRiskScore escalates to High Risk on night acoustic bursts + high humidity', () => {
  const result = calculateRiskScore({
    crop: 'Paddy',
    humidityPct: 81,
    tempC: 31,
    burstCount: 2,
    isNightWindow: true,
    pirMotionDetected: false,
    photoRiskLevel: null,
    lastBurstTimeLabel: '02:15 AM',
  });

  assert.equal(result.level, 'High Risk');
  assert.ok(result.score >= 70);
  assert.equal(result.rodentStatus, 'High Activity');
  assert.equal(result.spoilageRisk, 'High');
  assert.match(result.headlineReason, /02:15 AM/);
  assert.match(result.headlineReason, /Night Window/);
});

test('analyzeAcousticSpectrum ignores steady low-frequency hum and flags high-frequency scratch burst', () => {
  const sampleRate = 44100;
  const bins = new Uint8Array(512);
  const hzPerBin = sampleRate / 2 / bins.length;

  // Scenario 1: Steady low-frequency hum around 150 Hz
  for (let i = 0; i < bins.length; i++) {
    const hz = i * hzPerBin;
    bins[i] = hz >= 100 && hz <= 350 ? 180 : 10;
  }
  const humResult = analyzeAcousticSpectrum(bins, sampleRate, 12);
  assert.equal(humResult.isBurst, false);

  // Scenario 2: Sudden high-frequency scratching/squeaking spike around 4500 Hz
  for (let i = 0; i < bins.length; i++) {
    const hz = i * hzPerBin;
    if (hz >= 2500 && hz <= 6500) {
      bins[i] = 140;
    } else if (hz >= 100 && hz <= 350) {
      bins[i] = 40;
    } else {
      bins[i] = 12;
    }
  }
  const burstResult = analyzeAcousticSpectrum(bins, sampleRate, 14);
  assert.equal(burstResult.isBurst, true);
  assert.ok(burstResult.peakHz >= 2000 && burstResult.peakHz <= 8500);
});

test('getPreventiveChecklist maps rodent and moisture actions when both alerts trigger', () => {
  const assessment = calculateRiskScore({
    crop: 'Wheat',
    humidityPct: 78,
    tempC: 29,
    burstCount: 1,
    isNightWindow: true,
    pirMotionDetected: true,
    photoRiskLevel: 'Watch',
  });

  const checklist = getPreventiveChecklist(assessment, {
    crop: 'Wheat',
    humidityPct: 78,
    burstCount: 1,
    pirMotionDetected: true,
    photoRiskLevel: 'Watch',
  });

  assert.ok(checklist.some((s) => s.id === 'seal-door-gap'));
  assert.ok(checklist.some((s) => s.id === 'elevate-sacks'));
  assert.ok(checklist.some((s) => s.id === 'rebag-damaged-sack'));
});

test('estimateSavings totals grain and rupees saved accurately', () => {
  const records: IncidentRecord[] = [
    {
      id: '1',
      timestamp: 'Today, 02:15 AM',
      triggerType: 'Acoustic Burst',
      riskScore: 76,
      riskLevel: 'High Risk',
      confidencePct: 90,
      reason: 'Scratching burst',
      resolved: true,
      grainSavedKg: 45,
      moneySavedInr: 1850,
    },
    {
      id: '2',
      timestamp: 'Yesterday, 04:00 PM',
      triggerType: 'High Humidity',
      riskScore: 48,
      riskLevel: 'Watch',
      confidencePct: 84,
      reason: '78% humidity',
      resolved: false,
      grainSavedKg: 25,
      moneySavedInr: 950,
    },
  ];

  const totals = estimateSavings(records);
  assert.equal(totals.totalGrainSavedKg, 70);
  assert.equal(totals.totalMoneySavedInr, 2800);
  assert.equal(totals.resolvedCount, 1);
});
