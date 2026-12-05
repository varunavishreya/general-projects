import React, { useState } from 'react';
import { Check, Cpu, Mic, ShieldCheck, Warehouse } from 'lucide-react';
import type { CropType, MonitoringMode, StorageZoneConfig } from '../types';

interface ZoneSetupViewProps {
  initialConfig: StorageZoneConfig;
  isModal?: boolean;
  onComplete: (config: StorageZoneConfig) => void;
  onCancel?: () => void;
}

const CROPS: Array<{ id: CropType; note: string }> = [
  { id: 'Wheat', note: 'Safe below 68% humidity' },
  { id: 'Paddy', note: 'Safe below 65% humidity' },
  { id: 'Maize', note: 'Safe below 65% humidity' },
  { id: 'Pulses', note: 'Safe below 68% humidity' },
];

const BIHAR_DISTRICTS = ['Patna', 'Gaya', 'Muzaffarpur', 'Bhagalpur', 'Darbhanga', 'Purnia'];
const ZONE_PRESETS = ['Home Grain Room', 'PACS Godown 1', 'Veranda Sack Store'];

export const ZoneSetupView: React.FC<ZoneSetupViewProps> = ({
  initialConfig,
  isModal = false,
  onComplete,
  onCancel,
}) => {
  const [zoneName, setZoneName] = useState(initialConfig.zoneName);
  const [crop, setCrop] = useState<CropType>(initialConfig.crop);
  const [location, setLocation] = useState(initialConfig.location);
  const [mode, setMode] = useState<MonitoringMode>(initialConfig.mode);
  const [error, setError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedZone = zoneName.trim();
    const trimmedLoc = location.trim();

    if (!trimmedZone) {
      setError('Please enter a name for your storage room or godown.');
      return;
    }
    if (!trimmedLoc) {
      setError('Please enter your district or pincode in Bihar.');
      return;
    }

    setError(null);
    onComplete({
      ...initialConfig,
      zoneName: trimmedZone,
      crop,
      location: trimmedLoc,
      mode,
    });
  };

  return (
    <div className={isModal ? 'w-full' : 'min-h-screen bg-[#F8FAFC] py-8 px-4 sm:px-6 lg:px-8'}>
      <div
        className={`mx-auto max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white ${
          isModal ? '' : 'shadow-sm'
        }`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left photographic panel */}
          <div className="relative lg:col-span-5 min-h-[220px] lg:min-h-[540px] bg-slate-900 overflow-hidden">
            {!heroImgFailed ? (
              <img
                src="/src/assets/images/hero_grain_storage_1796450858117.jpg"
                alt="Dry Indian farm grain storage room with stacked burlap sacks on wooden pallets"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-950 to-slate-900 p-8 text-emerald-100">
                <Warehouse className="h-16 w-16 opacity-80" aria-hidden="true" />
              </div>
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/20"
            />
            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8 text-white">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-300 mb-2">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>GuardTheFarm Storage Protection</span>
              </div>
              <h1 className="font-display text-2xl font-bold leading-tight text-balance">
                Protect stored grain from rodents and dampness before loss begins.
              </h1>
              <p className="mt-2 text-sm text-slate-200 leading-relaxed">
                Set up your storage room in 30 seconds. Listen for night scratching bursts, check local humidity, or inspect sack corners with your camera.
              </p>
            </div>
          </div>

          {/* Right form panel */}
          <form onSubmit={handleSubmit} className="lg:col-span-7 p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                {isModal ? 'Update Storage Zone' : '1. Set Up Your Storage Zone'}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Tell us what you are storing and where your godown is located.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
              >
                {error}
              </div>
            )}

            {/* Storage Room Name */}
            <div className="space-y-2">
              <label htmlFor="zone-name-input" className="block text-sm font-semibold text-slate-900">
                Storage Area Name
              </label>
              <input
                id="zone-name-input"
                type="text"
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                placeholder="e.g., Home Grain Room or PACS Godown 1"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-2 focus:outline-emerald-700/20"
              />
              <div className="flex flex-wrap gap-2 pt-1">
                {ZONE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setZoneName(preset)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      zoneName === preset
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Crop Selection */}
            <div className="space-y-2">
              <span className="block text-sm font-semibold text-slate-900">Stored Crop</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {CROPS.map((item) => {
                  const selected = crop === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCrop(item.id)}
                      aria-pressed={selected}
                      className={`min-h-[48px] rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold">{item.id}</span>
                        {selected && <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />}
                      </div>
                      <span className="mt-0.5 block text-[11px] text-slate-500">{item.note}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* District / Pincode in Bihar */}
            <div className="space-y-2">
              <label htmlFor="location-input" className="block text-sm font-semibold text-slate-900">
                District or Pincode in Bihar
              </label>
              <input
                id="location-input"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Patna or 800001"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-2 focus:outline-emerald-700/20"
              />
              <div className="flex flex-wrap gap-2 pt-1">
                {BIHAR_DISTRICTS.map((dist) => (
                  <button
                    key={dist}
                    type="button"
                    onClick={() => setLocation(dist)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      location.toLowerCase() === dist.toLowerCase()
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {dist}
                  </button>
                ))}
              </div>
            </div>

            {/* Monitoring Mode */}
            <div className="space-y-2">
              <span className="block text-sm font-semibold text-slate-900">
                2. Choose Monitoring Mode
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMode('zero-hardware')}
                  aria-pressed={mode === 'zero-hardware'}
                  className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                    mode === 'zero-hardware'
                      ? 'border-emerald-700 bg-emerald-50/70'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="mt-0.5 rounded-lg bg-emerald-100 p-2 text-emerald-800 shrink-0">
                    <Mic className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Zero-Hardware Mode</div>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                      Uses your phone or laptop microphone for Night Acoustic Watch + automatic local humidity.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('sensor')}
                  aria-pressed={mode === 'sensor'}
                  className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                    mode === 'sensor'
                      ? 'border-emerald-700 bg-emerald-50/70'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-800 shrink-0">
                    <Cpu className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Low-Cost Sensor Mode</div>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                      Connects ~₹500 ESP32 + DHT11 + PIR motion feed alongside microphone &amp; demo triggers.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              {isModal && onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                className="min-h-[44px] rounded-lg bg-emerald-700 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              >
                {isModal ? 'Save Zone Settings' : 'Start Monitoring'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
