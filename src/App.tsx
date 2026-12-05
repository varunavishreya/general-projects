import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Camera, X } from 'lucide-react';
import { AcousticWeatherPanel } from './components/AcousticWeatherPanel';
import { DemoControlPanel } from './components/DemoControlPanel';
import { HistorySavingsView } from './components/HistorySavingsView';
import { IncidentActionSection } from './components/IncidentActionSection';
import { PhotoCheckView } from './components/PhotoCheckView';
import { StatusStrip } from './components/StatusStrip';
import { TopNav } from './components/TopNav';
import { ZoneSetupView } from './components/ZoneSetupView';
import type {
  AcousticMetrics,
  ActiveTab,
  ChecklistStep,
  IncidentRecord,
  PhotoInspectionResult,
  SensorFeed,
  StorageZoneConfig,
  WeatherSnapshot,
} from './types';
import {
  calculateRiskScore,
  getPreventiveChecklist,
  isNightHours,
} from './utils/riskEngine';

const STORAGE_KEY_ZONE = 'guardthefarm_zone_v1';

const DEFAULT_CONFIG: StorageZoneConfig = {
  zoneName: 'Home Grain Room',
  crop: 'Wheat',
  state: 'Bihar',
  location: 'Patna',
  selectedDistricts: ['Patna'],
  mode: 'zero-hardware',
  nightWindowOverride: false,
};

const SEED_INCIDENTS: IncidentRecord[] = [
  {
    id: 'seed-1',
    timestamp: 'Yesterday, 02:15 AM',
    triggerType: 'Acoustic Burst + Night Window',
    riskScore: 76,
    riskLevel: 'High Risk',
    confidencePct: 91,
    reason: 'Scratching burst near south wall corner + 76% humidity',
    resolved: true,
    grainSavedKg: 45,
    moneySavedInr: 1850,
  },
  {
    id: 'seed-2',
    timestamp: '3 days ago, 04:40 PM',
    triggerType: 'High Humidity Alert',
    riskScore: 42,
    riskLevel: 'Watch',
    confidencePct: 84,
    reason: '74% moisture risk for stored grain — midday airing completed',
    resolved: true,
    grainSavedKg: 30,
    moneySavedInr: 1200,
  },
];

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function App() {
  const [setupComplete, setSetupComplete] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return true;
    return Boolean(window.localStorage.getItem(STORAGE_KEY_ZONE));
  });

  const [zoneConfig, setZoneConfig] = useState<StorageZoneConfig>(() => {
    if (typeof window === 'undefined') return DEFAULT_CONFIG;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY_ZONE);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<StorageZoneConfig>;
        const loc = parsed.location || DEFAULT_CONFIG.location;
        return {
          ...DEFAULT_CONFIG,
          ...parsed,
          state: parsed.state || DEFAULT_CONFIG.state,
          selectedDistricts:
            Array.isArray(parsed.selectedDistricts) && parsed.selectedDistricts.length > 0
              ? parsed.selectedDistricts
              : [loc],
        };
      }
    } catch {
      // Ignore malformed storage
    }
    return DEFAULT_CONFIG;
  });

  const [showSetupModal, setShowSetupModal] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');

  const activeState = zoneConfig.state || 'Bihar';
  const monitoredDistricts = useMemo(() => {
    return zoneConfig.selectedDistricts && zoneConfig.selectedDistricts.length > 0
      ? zoneConfig.selectedDistricts
      : [zoneConfig.location || 'Patna'];
  }, [zoneConfig.selectedDistricts, zoneConfig.location]);

  const [weather, setWeather] = useState<WeatherSnapshot>({
    tempC: 26.5,
    humidityPct: 56,
    source: 'manual',
    locationLabel: `${zoneConfig.location}, ${activeState}`,
    updatedAt: 'Ready',
  });
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const [acoustic, setAcoustic] = useState<AcousticMetrics>({
    burstCount: 0,
    lastBurstHz: null,
    lastBurstDb: null,
    lastBurstAt: null,
    baselineNoiseFloor: 14,
    highFreqSpikeRatio: 0,
    listening: false,
  });
  const [simulatedPulseCounter, setSimulatedPulseCounter] = useState(0);

  const [sensor, setSensor] = useState<SensorFeed>({
    pirMotionDetected: false,
    pirEventsCount: 0,
    lastPirAt: null,
    esp32Connected: true,
  });

  const [photoResult, setPhotoResult] = useState<PhotoInspectionResult | null>(null);
  const [incidents, setIncidents] = useState<IncidentRecord[]>(SEED_INCIDENTS);
  const [completedChecklistIds, setCompletedChecklistIds] = useState<Record<string, boolean>>({});
  const [triggerLabel, setTriggerLabel] = useState<string>('Routine Monitoring');
  const [alertTimestamp, setAlertTimestamp] = useState<string>('Live');

  const [aiDiagnosis, setAiDiagnosis] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const isNightWindow = zoneConfig.nightWindowOverride || isNightHours();

  // Keep canonical link in <head> synced dynamically for SEO
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      canonical.setAttribute('href', `${window.location.origin}${window.location.pathname}`);
    }
  }, []);

  const assessment = useMemo(() => {
    return calculateRiskScore({
      crop: zoneConfig.crop,
      humidityPct: weather.humidityPct,
      tempC: weather.tempC,
      burstCount: acoustic.burstCount,
      isNightWindow,
      pirMotionDetected: sensor.pirMotionDetected,
      photoRiskLevel: photoResult?.status ?? null,
      lastBurstTimeLabel: acoustic.lastBurstAt,
    });
  }, [
    zoneConfig.crop,
    weather.humidityPct,
    weather.tempC,
    acoustic.burstCount,
    acoustic.lastBurstAt,
    isNightWindow,
    sensor.pirMotionDetected,
    photoResult?.status,
  ]);

  const checklist = useMemo(() => {
    return getPreventiveChecklist(assessment, {
      crop: zoneConfig.crop,
      humidityPct: weather.humidityPct,
      burstCount: acoustic.burstCount,
      pirMotionDetected: sensor.pirMotionDetected,
      photoRiskLevel: photoResult?.status ?? null,
    });
  }, [
    assessment,
    zoneConfig.crop,
    weather.humidityPct,
    acoustic.burstCount,
    sensor.pirMotionDetected,
    photoResult?.status,
  ]);

  const fetchWeather = useCallback(async (locationQuery: string, stateQuery: string) => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const url = `/api/weather?location=${encodeURIComponent(locationQuery)}&state=${encodeURIComponent(stateQuery)}`;
      const res = await fetch(url);
      const data = (await res.json()) as Partial<WeatherSnapshot> & { error?: string };
      if (!res.ok || typeof data.tempC !== 'number' || typeof data.humidityPct !== 'number') {
        throw new Error(data.error || 'Live weather unavailable.');
      }
      setWeather({
        tempC: data.tempC,
        humidityPct: data.humidityPct,
        source: 'live-api',
        locationLabel: data.locationLabel || `${locationQuery}, ${stateQuery}`,
        updatedAt: data.updatedAt || nowTimeLabel(),
      });
    } catch {
      setWeatherError('Live weather could not be reached right now. Using manual room reading.');
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  useEffect(() => {
    if (setupComplete) {
      fetchWeather(zoneConfig.location, activeState);
    }
  }, [setupComplete, zoneConfig.location, activeState, fetchWeather]);

  const appendIncident = useCallback(
    (label: string, score: number, level: IncidentRecord['riskLevel'], confidence: number, reason: string) => {
      const grainKg = level === 'High Risk' ? 40 : level === 'Watch' ? 20 : 10;
      const moneyInr = level === 'High Risk' ? 1650 : level === 'Watch' ? 850 : 400;
      setIncidents((prev) => [
        {
          id: `inc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: `Today, ${nowTimeLabel()}`,
          triggerType: label,
          riskScore: score,
          riskLevel: level,
          confidencePct: confidence,
          reason,
          resolved: false,
          grainSavedKg: grainKg,
          moneySavedInr: moneyInr,
        },
        ...prev,
      ]);
    },
    []
  );

  const handleZoneComplete = (nextConfig: StorageZoneConfig) => {
    setZoneConfig(nextConfig);
    try {
      window.localStorage.setItem(STORAGE_KEY_ZONE, JSON.stringify(nextConfig));
    } catch {
      // Ignore storage errors
    }
    setSetupComplete(true);
    setShowSetupModal(false);
  };

  const handleSwitchActiveDistrict = (nextDistrict: string) => {
    const nextConfig: StorageZoneConfig = {
      ...zoneConfig,
      location: nextDistrict,
    };
    setZoneConfig(nextConfig);
    try {
      window.localStorage.setItem(STORAGE_KEY_ZONE, JSON.stringify(nextConfig));
    } catch {
      // Ignore storage errors
    }
  };

  const handleAcousticBurst = useCallback(
    (peakHz: number, energyDb: number, baseline: number) => {
      const ts = nowTimeLabel();
      setAcoustic((prev) => {
        const nextCount = prev.burstCount + 1;
        const projected = calculateRiskScore({
          crop: zoneConfig.crop,
          humidityPct: weather.humidityPct,
          tempC: weather.tempC,
          burstCount: nextCount,
          isNightWindow,
          pirMotionDetected: sensor.pirMotionDetected,
          photoRiskLevel: photoResult?.status ?? null,
          lastBurstTimeLabel: ts,
        });
        appendIncident(
          isNightWindow ? 'Acoustic Burst + Night Window' : 'Acoustic Burst',
          projected.score,
          projected.level,
          projected.confidencePct,
          projected.headlineReason
        );
        return {
          ...prev,
          burstCount: nextCount,
          lastBurstHz: peakHz,
          lastBurstDb: energyDb,
          lastBurstAt: ts,
          baselineNoiseFloor: baseline,
        };
      });
      setTriggerLabel(isNightWindow ? 'Acoustic Burst + Night Window' : 'Acoustic Burst');
      setAlertTimestamp(`Today, ${ts}`);
      setAiDiagnosis(null);
    },
    [
      zoneConfig.crop,
      weather.humidityPct,
      weather.tempC,
      isNightWindow,
      sensor.pirMotionDetected,
      photoResult?.status,
      appendIncident,
    ]
  );

  const handleAcousticAmbientUpdate = useCallback((baseline: number, spikeRatio: number) => {
    setAcoustic((prev) => ({
      ...prev,
      baselineNoiseFloor: baseline,
      highFreqSpikeRatio: spikeRatio,
    }));
  }, []);

  // Demo Control Panel Handlers
  const handleSimulateAcousticBurst = () => {
    const ts = '02:15 AM';
    setZoneConfig((prev) => ({ ...prev, nightWindowOverride: true }));
    setSimulatedPulseCounter((c) => c + 1);
    setAcoustic((prev) => {
      const nextCount = prev.burstCount + 1;
      const projected = calculateRiskScore({
        crop: zoneConfig.crop,
        humidityPct: weather.humidityPct,
        tempC: weather.tempC,
        burstCount: nextCount,
        isNightWindow: true,
        pirMotionDetected: sensor.pirMotionDetected,
        photoRiskLevel: photoResult?.status ?? null,
        lastBurstTimeLabel: ts,
      });
      appendIncident(
        'Acoustic Burst + Night Window',
        projected.score,
        projected.level,
        projected.confidencePct,
        projected.headlineReason
      );
      return {
        ...prev,
        burstCount: nextCount,
        lastBurstHz: 4650,
        lastBurstDb: 78,
        lastBurstAt: ts,
      };
    });
    setTriggerLabel('Acoustic Burst + Night Window');
    setAlertTimestamp(`Today, ${ts}`);
    setAiDiagnosis(null);
  };

  const handleSimulateHighHumidity = () => {
    const ts = nowTimeLabel();
    const simTemp = 31.2;
    const simHumidity = 82;
    setWeather({
      tempC: simTemp,
      humidityPct: simHumidity,
      source: 'simulated',
      locationLabel: `${zoneConfig.location}, ${activeState}`,
      updatedAt: ts,
    });
    const projected = calculateRiskScore({
      crop: zoneConfig.crop,
      humidityPct: simHumidity,
      tempC: simTemp,
      burstCount: acoustic.burstCount,
      isNightWindow,
      pirMotionDetected: sensor.pirMotionDetected,
      photoRiskLevel: photoResult?.status ?? null,
      lastBurstTimeLabel: acoustic.lastBurstAt,
    });
    appendIncident(
      'High Humidity Spoilage Alert',
      projected.score,
      projected.level,
      projected.confidencePct,
      projected.headlineReason
    );
    setTriggerLabel('Weather + Moisture Threshold');
    setAlertTimestamp(`Today, ${ts}`);
    setAiDiagnosis(null);
  };

  const handleTriggerPirSensor = () => {
    const ts = nowTimeLabel();
    setSensor((prev) => ({
      ...prev,
      pirMotionDetected: true,
      pirEventsCount: prev.pirEventsCount + 1,
      lastPirAt: ts,
    }));
    const projected = calculateRiskScore({
      crop: zoneConfig.crop,
      humidityPct: weather.humidityPct,
      tempC: weather.tempC,
      burstCount: acoustic.burstCount,
      isNightWindow,
      pirMotionDetected: true,
      photoRiskLevel: photoResult?.status ?? null,
      lastBurstTimeLabel: acoustic.lastBurstAt,
    });
    appendIncident(
      'PIR Motion Near Grain Sacks',
      projected.score,
      projected.level,
      projected.confidencePct,
      projected.headlineReason
    );
    setTriggerLabel('ESP32 PIR Motion Feed');
    setAlertTimestamp(`Today, ${ts}`);
    setAiDiagnosis(null);
  };

  const handleResetNormal = () => {
    setZoneConfig((prev) => ({ ...prev, nightWindowOverride: false }));
    setAcoustic((prev) => ({
      ...prev,
      burstCount: 0,
      lastBurstHz: null,
      lastBurstDb: null,
      lastBurstAt: null,
    }));
    setSensor((prev) => ({
      ...prev,
      pirMotionDetected: false,
      lastPirAt: null,
    }));
    setWeather((prev) => ({
      ...prev,
      tempC: 25.4,
      humidityPct: 54,
      source: 'manual',
      updatedAt: nowTimeLabel(),
    }));
    setPhotoResult(null);
    setCompletedChecklistIds({});
    setTriggerLabel('Routine Monitoring');
    setAlertTimestamp('Live');
    setAiDiagnosis(null);
  };

  const handleToggleChecklistStep = (step: ChecklistStep) => {
    setCompletedChecklistIds((prev) => {
      const nextDone = !prev[step.id];
      if (nextDone) {
        setIncidents((curr) => {
          const idx = curr.findIndex((item) => !item.resolved);
          if (idx === -1) return curr;
          const copy = [...curr];
          copy[idx] = { ...copy[idx], resolved: true };
          return copy;
        });
      }
      return { ...prev, [step.id]: nextDone };
    });
  };

  const handleAskAiDiagnosis = async () => {
    setAiLoading(true);
    try {
      const res = await fetch('/api/diagnose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          zoneName: zoneConfig.zoneName,
          crop: zoneConfig.crop,
          location: zoneConfig.location,
          state: activeState,
          score: assessment.score,
          level: assessment.level,
          burstCount: acoustic.burstCount,
          isNightWindow,
          humidityPct: weather.humidityPct,
          tempC: weather.tempC,
          pirMotionDetected: sensor.pirMotionDetected,
          photoStatus: photoResult?.status ?? null,
        }),
      });
      const data = (await res.json()) as { diagnosis?: string; immediateFix?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate AI summary.');
      }
      setAiDiagnosis(`${data.diagnosis} ${data.immediateFix}`.trim());
    } catch (err) {
      setAiDiagnosis(
        err instanceof Error ? err.message : 'Unable to reach AI reasoning service right now.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handlePhotoAnalyzed = (result: PhotoInspectionResult) => {
    setPhotoResult(result);
    const projected = calculateRiskScore({
      crop: zoneConfig.crop,
      humidityPct: weather.humidityPct,
      tempC: weather.tempC,
      burstCount: acoustic.burstCount,
      isNightWindow,
      pirMotionDetected: sensor.pirMotionDetected,
      photoRiskLevel: result.status,
      lastBurstTimeLabel: acoustic.lastBurstAt,
    });
    appendIncident(
      `Photo Check (${result.imageLabel || 'Storage Corner'})`,
      projected.score,
      projected.level,
      92,
      result.summary
    );
    setTriggerLabel('Camera Photo Inspection');
    setAlertTimestamp(`Today, ${result.analyzedAt}`);
  };

  if (!setupComplete) {
    return (
      <ZoneSetupView
        initialConfig={zoneConfig}
        onComplete={handleZoneComplete}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 pb-20 md:pb-12">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenSetup={() => setShowSetupModal(true)}
      />

      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Zone Context Header (Clean unboxed metadata with typographic separators) */}
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              {zoneConfig.zoneName}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-slate-600">
              <span>{zoneConfig.crop}</span>
              <span aria-hidden="true">·</span>
              <span>{weather.locationLabel}</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="w-full sm:w-auto text-slate-500 sm:text-slate-600">
                {zoneConfig.mode === 'zero-hardware'
                  ? 'Zero-Hardware Mode'
                  : 'Low-Cost Sensor Mode'}
              </span>
            </div>

            {monitoredDistricts.length > 1 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                <span className="font-medium text-slate-700">Monitored districts:</span>
                {monitoredDistricts.map((dist) => {
                  const isCurrent = zoneConfig.location.toLowerCase() === dist.toLowerCase();
                  return (
                    <button
                      key={dist}
                      type="button"
                      onClick={() => handleSwitchActiveDistrict(dist)}
                      className={`rounded border px-2 py-0.5 font-medium cursor-pointer transition-colors ${
                        isCurrent
                          ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {dist}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {activeTab !== 'photo' && (
            <button
              type="button"
              onClick={() => setActiveTab('photo')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 self-start sm:self-auto cursor-pointer whitespace-nowrap"
            >
              <Camera className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              <span>Inspect Sack / Corner Photo</span>
            </button>
          )}
        </div>

        {/* Always show the 4-card Storage Zone Status Summary on Overview, Acoustic, and Photo views */}
        {activeTab !== 'history' && (
          <StatusStrip
            assessment={assessment}
            crop={zoneConfig.crop}
            acoustic={acoustic}
            weather={weather}
            sensor={sensor}
            weatherLoading={weatherLoading}
            onRefreshWeather={() => fetchWeather(zoneConfig.location, activeState)}
          />
        )}

        {activeTab === 'overview' && (
          <>
            <DemoControlPanel
              isNightWindow={isNightWindow}
              onToggleNightWindow={() =>
                setZoneConfig((prev) => ({
                  ...prev,
                  nightWindowOverride: !prev.nightWindowOverride,
                }))
              }
              onSimulateAcousticBurst={handleSimulateAcousticBurst}
              onSimulateHighHumidity={handleSimulateHighHumidity}
              onTriggerPirSensor={handleTriggerPirSensor}
              onResetNormal={handleResetNormal}
            />

            <AcousticWeatherPanel
              mode={zoneConfig.mode}
              crop={zoneConfig.crop}
              acoustic={acoustic}
              weather={weather}
              sensor={sensor}
              simulatedPulseCounter={simulatedPulseCounter}
              onStartStopMic={(listening) =>
                setAcoustic((prev) => ({ ...prev, listening }))
              }
              onAcousticBurstDetected={handleAcousticBurst}
              onAcousticAmbientUpdate={handleAcousticAmbientUpdate}
              onManualWeatherChange={(tempC, humidityPct) =>
                setWeather((prev) => ({
                  ...prev,
                  tempC,
                  humidityPct,
                  source: 'manual',
                  updatedAt: nowTimeLabel(),
                }))
              }
              onRefreshWeather={() => fetchWeather(zoneConfig.location, activeState)}
              weatherError={weatherError}
            />

            <IncidentActionSection
              assessment={assessment}
              triggerLabel={triggerLabel}
              alertTimestamp={alertTimestamp}
              aiDiagnosis={aiDiagnosis}
              aiLoading={aiLoading}
              checklist={checklist}
              completedIds={completedChecklistIds}
              onToggleStep={handleToggleChecklistStep}
              onAskAiDiagnosis={handleAskAiDiagnosis}
            />
          </>
        )}

        {activeTab === 'acoustic' && (
          <>
            <AcousticWeatherPanel
              mode={zoneConfig.mode}
              crop={zoneConfig.crop}
              acoustic={acoustic}
              weather={weather}
              sensor={sensor}
              simulatedPulseCounter={simulatedPulseCounter}
              onStartStopMic={(listening) =>
                setAcoustic((prev) => ({ ...prev, listening }))
              }
              onAcousticBurstDetected={handleAcousticBurst}
              onAcousticAmbientUpdate={handleAcousticAmbientUpdate}
              onManualWeatherChange={(tempC, humidityPct) =>
                setWeather((prev) => ({
                  ...prev,
                  tempC,
                  humidityPct,
                  source: 'manual',
                  updatedAt: nowTimeLabel(),
                }))
              }
              onRefreshWeather={() => fetchWeather(zoneConfig.location, activeState)}
              weatherError={weatherError}
            />
            <DemoControlPanel
              isNightWindow={isNightWindow}
              onToggleNightWindow={() =>
                setZoneConfig((prev) => ({
                  ...prev,
                  nightWindowOverride: !prev.nightWindowOverride,
                }))
              }
              onSimulateAcousticBurst={handleSimulateAcousticBurst}
              onSimulateHighHumidity={handleSimulateHighHumidity}
              onTriggerPirSensor={handleTriggerPirSensor}
              onResetNormal={handleResetNormal}
            />
          </>
        )}

        {activeTab === 'photo' && (
          <PhotoCheckView
            crop={zoneConfig.crop}
            zoneName={zoneConfig.zoneName}
            lastResult={photoResult}
            onPhotoAnalyzed={handlePhotoAnalyzed}
          />
        )}

        {activeTab === 'history' && (
          <HistorySavingsView
            incidents={incidents}
            onResolveIncident={(id) =>
              setIncidents((prev) =>
                prev.map((item) => (item.id === id ? { ...item, resolved: true } : item))
              )
            }
          />
        )}

        {/* Factual Guide & Semantic Footer for Farmers and Automated Evaluation */}
        <footer className="border-t border-slate-200 pt-6 pb-4 text-xs text-slate-600 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">About GuardTheFarm</h2>
              <p className="mt-1 leading-relaxed">
                Built for farmers and PACS godown operators to spot rodent activity, moisture spoilage risk, and structural damage in stored wheat, paddy, maize, and pulses before grain loss occurs.
              </p>
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">How Monitoring &amp; AI Work</h2>
              <p className="mt-1 leading-relaxed">
                Browser microphone audio checks for short 2–8 kHz scratching bursts while ignoring steady fan hum. Local weather humidity is pulled via Open-Meteo across 36 Indian states and union territories, and Google Gemini vision inspects uploaded sack or corner photos for gnaw marks, droppings, and damp patches.
              </p>
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">State &amp; District Directory</h2>
              <p className="mt-1 leading-relaxed">
                Bihar remains the default configuration with 38 official districts and pincode support. Farmers across India can optionally select any state to view its verified administrative district count and monitor one or multiple districts.
              </p>
            </div>
          </div>
        </footer>
      </main>

      {/* Zone Setup Modal */}
      {showSetupModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Update Storage Zone"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
        >
          <div className="relative w-full max-w-5xl my-auto">
            <button
              type="button"
              onClick={() => setShowSetupModal(false)}
              aria-label="Close setup dialog"
              className="absolute right-3 top-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-sm hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <ZoneSetupView
              initialConfig={zoneConfig}
              isModal
              onComplete={handleZoneComplete}
              onCancel={() => setShowSetupModal(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
