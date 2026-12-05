import React from 'react';
import {
  AlertTriangle,
  CloudRain,
  OctagonAlert,
  Radio,
  RefreshCw,
  ShieldCheck,
  Thermometer,
} from 'lucide-react';
import type { AcousticMetrics, RiskAssessment, SensorFeed, WeatherSnapshot } from '../types';
import { getCropHumidityThreshold } from '../utils/riskEngine';
import type { CropType } from '../types';

interface StatusStripProps {
  assessment: RiskAssessment;
  crop: CropType;
  acoustic: AcousticMetrics;
  weather: WeatherSnapshot;
  sensor: SensorFeed;
  weatherLoading: boolean;
  onRefreshWeather: () => void;
}

export const StatusStrip: React.FC<StatusStripProps> = ({
  assessment,
  crop,
  acoustic,
  weather,
  sensor,
  weatherLoading,
  onRefreshWeather,
}) => {
  const safeRhLimit = getCropHumidityThreshold(crop);

  const riskVisuals =
    assessment.level === 'High Risk'
      ? {
          bg: 'bg-red-50 border-red-200',
          badgeBg: 'bg-red-700 text-white',
          scoreText: 'text-red-700',
          Icon: OctagonAlert,
        }
      : assessment.level === 'Watch'
        ? {
            bg: 'bg-amber-50 border-amber-200',
            badgeBg: 'bg-amber-600 text-white',
            scoreText: 'text-amber-700',
            Icon: AlertTriangle,
          }
        : {
            bg: 'bg-emerald-50 border-emerald-200',
            badgeBg: 'bg-emerald-700 text-white',
            scoreText: 'text-emerald-700',
            Icon: ShieldCheck,
          };

  const RiskIcon = riskVisuals.Icon;

  const rodentColor =
    assessment.rodentStatus === 'High Activity'
      ? 'text-red-700'
      : assessment.rodentStatus === 'Movement Detected'
        ? 'text-amber-700'
        : 'text-emerald-700';

  const spoilageColor =
    assessment.spoilageRisk === 'High'
      ? 'text-red-700'
      : assessment.spoilageRisk === 'Moderate'
        ? 'text-amber-700'
        : 'text-emerald-700';

  return (
    <section aria-label="Storage zone status summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Card 1: Overall Risk Score */}
      <div className={`rounded-xl border p-5 ${riskVisuals.bg}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700">Overall Risk Score</span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${riskVisuals.badgeBg}`}
          >
            <RiskIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{assessment.level}</span>
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span
            data-testid="overall-risk-score"
            className={`font-mono text-4xl font-bold tabular-nums ${riskVisuals.scoreText}`}
          >
            {assessment.score}
          </span>
          <span className="font-mono text-sm text-slate-600 tabular-nums">/ 100</span>
        </div>
        <p className="mt-2 text-xs text-slate-600 tabular-nums">
          Confidence: {assessment.confidencePct}% · {assessment.level === 'Safe' ? 'Normal storage' : 'Action recommended'}
        </p>
      </div>

      {/* Card 2: Rodent Activity Status */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-600">Rodent Activity Status</span>
          <Radio className="h-4 w-4 text-slate-400" aria-hidden="true" />
        </div>
        <div className={`mt-3 font-display text-2xl font-bold ${rodentColor}`}>
          {assessment.rodentStatus}
        </div>
        <p className="mt-2 text-xs text-slate-600 tabular-nums">
          {acoustic.burstCount} burst{acoustic.burstCount === 1 ? '' : 's'} · PIR:{' '}
          {sensor.pirMotionDetected ? 'Motion seen' : 'Clear'}
        </p>
      </div>

      {/* Card 3: Weather / Spoilage Risk */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-600">Weather / Spoilage Risk</span>
          <CloudRain className="h-4 w-4 text-slate-400" aria-hidden="true" />
        </div>
        <div className={`mt-3 font-display text-2xl font-bold ${spoilageColor}`}>
          {assessment.spoilageRisk} Risk
        </div>
        <p className="mt-2 text-xs text-slate-600 tabular-nums">
          {crop} safe limit: &lt;{safeRhLimit}% RH · Mold watch {weather.humidityPct >= safeRhLimit ? 'active' : 'off'}
        </p>
      </div>

      {/* Card 4: Current Temperature & Humidity */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-600">Temperature &amp; Humidity</span>
          <button
            type="button"
            onClick={onRefreshWeather}
            disabled={weatherLoading}
            aria-label="Refresh local weather"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${weatherLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
        <div className="mt-2.5 flex items-baseline gap-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
          <span>{weather.tempC}°C</span>
          <span className="text-slate-300 font-normal">/</span>
          <span>{weather.humidityPct}%</span>
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-600 truncate">
          <Thermometer className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {weather.source === 'live-api'
              ? `Live (${weather.locationLabel})`
              : weather.source === 'simulated'
                ? 'Simulated high-moisture test'
                : 'Manual room reading'}
          </span>
        </p>
      </div>
    </section>
  );
};
