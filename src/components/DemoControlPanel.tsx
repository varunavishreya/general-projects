import React from 'react';
import { CloudRain, Moon, Radio, RotateCcw, Volume2 } from 'lucide-react';

interface DemoControlPanelProps {
  isNightWindow: boolean;
  onToggleNightWindow: () => void;
  onSimulateAcousticBurst: () => void;
  onSimulateHighHumidity: () => void;
  onTriggerPirSensor: () => void;
  onResetNormal: () => void;
}

export const DemoControlPanel: React.FC<DemoControlPanelProps> = ({
  isNightWindow,
  onToggleNightWindow,
  onSimulateAcousticBurst,
  onSimulateHighHumidity,
  onTriggerPirSensor,
  onResetNormal,
}) => {
  return (
    <section
      aria-label="Live demo control panel"
      className="rounded-xl border border-slate-200 bg-white p-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Hackathon Demo Control Panel
          </h2>
          <p className="text-xs text-slate-600">
            Test live alerts instantly in a noisy hall without waiting for nighttime activity.
          </p>
        </div>

        <label className="inline-flex min-h-[40px] items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isNightWindow}
            onChange={onToggleNightWindow}
            className="h-4 w-4 accent-emerald-700 rounded cursor-pointer"
          />
          <Moon className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
          <span className="whitespace-nowrap">Night Window (10 PM – 5 AM)</span>
        </label>
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={onSimulateAcousticBurst}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 transition-colors hover:bg-amber-100 cursor-pointer"
        >
          <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Simulate Night Squeak/Scratch</span>
        </button>

        <button
          type="button"
          onClick={onSimulateHighHumidity}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-sky-300 bg-sky-50 px-4 py-2.5 text-sm font-semibold text-sky-900 transition-colors hover:bg-sky-100 cursor-pointer"
        >
          <CloudRain className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Simulate High Humidity</span>
        </button>

        <button
          type="button"
          onClick={onTriggerPirSensor}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-900 transition-colors hover:bg-rose-100 cursor-pointer"
        >
          <Radio className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Trigger Optional PIR Sensor</span>
        </button>

        <button
          type="button"
          onClick={onResetNormal}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Reset Normal</span>
        </button>
      </div>
    </section>
  );
};
