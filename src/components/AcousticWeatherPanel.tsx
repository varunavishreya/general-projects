import React, { useEffect, useRef, useState } from 'react';
import { Cpu, Mic, MicOff, Sliders, ThermometerSun } from 'lucide-react';
import type {
  AcousticMetrics,
  CropType,
  MonitoringMode,
  SensorFeed,
  WeatherSnapshot,
} from '../types';
import { analyzeAcousticSpectrum, getCropHumidityThreshold } from '../utils/riskEngine';

interface AcousticWeatherPanelProps {
  mode: MonitoringMode;
  crop: CropType;
  acoustic: AcousticMetrics;
  weather: WeatherSnapshot;
  sensor: SensorFeed;
  simulatedPulseCounter: number;
  onStartStopMic: (listening: boolean) => void;
  onAcousticBurstDetected: (peakHz: number, energyDb: number, baseline: number) => void;
  onAcousticAmbientUpdate: (baseline: number, spikeRatio: number) => void;
  onManualWeatherChange: (tempC: number, humidityPct: number) => void;
  onRefreshWeather: () => void;
  weatherError: string | null;
}

export const AcousticWeatherPanel: React.FC<AcousticWeatherPanelProps> = ({
  mode,
  crop,
  acoustic,
  weather,
  sensor,
  simulatedPulseCounter,
  onStartStopMic,
  onAcousticBurstDetected,
  onAcousticAmbientUpdate,
  onManualWeatherChange,
  onRefreshWeather,
  weatherError,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const baselineRef = useRef<number>(acoustic.baselineNoiseFloor);
  const lastBurstTimeRef = useRef<number>(0);
  const lastUiSyncRef = useRef<number>(0);
  const historyBarsRef = useRef<number[]>(new Array(48).fill(8));
  const pulseBoostRef = useRef<number>(0);

  const [micError, setMicError] = useState<string | null>(null);
  const [showManualWeather, setShowManualWeather] = useState(false);

  // Trigger visible spike cluster on the live bar waveform when demo burst button is clicked
  useEffect(() => {
    if (simulatedPulseCounter > 0) {
      pulseBoostRef.current = 94;
      historyBarsRef.current = [
        ...historyBarsRef.current.slice(4),
        62,
        88,
        96,
        74,
      ];
    }
  }, [simulatedPulseCounter]);

  const stopMicrophone = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    onStartStopMic(false);
  };

  const startMicrophone = async () => {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone access is not supported in this browser. Use the Demo Controls to test alerts.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.25;
      source.connect(analyser);

      streamRef.current = stream;
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      onStartStopMic(true);
    } catch {
      setMicError('Microphone permission was blocked. Allow microphone access or use the Demo Controls.');
      onStartStopMic(false);
    }
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      if (audioCtxRef.current) audioCtxRef.current.close().catch(() => {});
    };
  }, []);

  // Canvas animation loop (always draws clean live sound-level bar; throttles React updates)
  useEffect(() => {
    let active = true;
    const freqBuffer = new Uint8Array(512);

    const drawFrame = (now: number) => {
      if (!active) return;

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          let currentBar = 8;
          let burstFlag = false;

          if (acoustic.listening && analyserRef.current && audioCtxRef.current) {
            analyserRef.current.getByteFrequencyData(freqBuffer);
            const result = analyzeAcousticSpectrum(
              freqBuffer,
              audioCtxRef.current.sampleRate,
              baselineRef.current
            );
            baselineRef.current = result.nextBaseline;
            currentBar = Math.max(6, result.normalizedLevel);

            if (result.isBurst && now - lastBurstTimeRef.current > 1800) {
              lastBurstTimeRef.current = now;
              burstFlag = true;
              onAcousticBurstDetected(result.peakHz, result.highFreqEnergy, result.nextBaseline);
            } else if (now - lastUiSyncRef.current > 350) {
              lastUiSyncRef.current = now;
              const ratio =
                result.lowFreqEnergy > 0
                  ? Number((result.highFreqEnergy / result.lowFreqEnergy).toFixed(2))
                  : 0;
              onAcousticAmbientUpdate(result.nextBaseline, ratio);
            }
          } else {
            // Quiet idle wave or simulated burst decay
            if (pulseBoostRef.current > 14) {
              currentBar = Math.round(pulseBoostRef.current);
              pulseBoostRef.current *= 0.94;
              burstFlag = currentBar > 60;
            } else {
              currentBar = Math.round(7 + Math.sin(now / 420) * 3);
            }
          }

          if (now - lastUiSyncRef.current > 220 || burstFlag) {
            lastUiSyncRef.current = now;
            historyBarsRef.current = [...historyBarsRef.current.slice(1), currentBar];
          }

          const width = canvas.width;
          const height = canvas.height;
          ctx.clearRect(0, 0, width, height);

          // Background grid line for burst threshold
          const thresholdY = height * 0.34;
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(0, thresholdY);
          ctx.lineTo(width, thresholdY);
          ctx.stroke();
          ctx.setLineDash([]);

          // Label threshold quietly inside canvas
          ctx.fillStyle = '#64748B';
          ctx.font = '11px "IBM Plex Mono", monospace';
          ctx.fillText('Burst Threshold (2–8 kHz)', 8, thresholdY - 6);

          if (acoustic.lastBurstHz) {
            ctx.fillStyle = '#B91C1C';
            ctx.fillText(`Last Spike: ${acoustic.lastBurstHz} Hz`, width - 165, thresholdY - 6);
          }

          const bars = historyBarsRef.current;
          const barGap = 3;
          const barWidth = Math.max(4, (width - barGap * (bars.length - 1)) / bars.length);

          bars.forEach((val, idx) => {
            const barHeight = Math.max(4, (val / 100) * (height - 16));
            const x = idx * (barWidth + barGap);
            const y = height - barHeight;
            ctx.fillStyle = val >= 66 ? '#DC2626' : val >= 42 ? '#D97706' : '#15803D';
            ctx.beginPath();
            ctx.roundRect(x, y, barWidth, barHeight, 3);
            ctx.fill();
          });
        }
      }

      rafRef.current = requestAnimationFrame(drawFrame);
    };

    rafRef.current = requestAnimationFrame(drawFrame);
    return () => {
      active = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [acoustic.listening, acoustic.lastBurstHz, onAcousticAmbientUpdate, onAcousticBurstDetected]);

  const safeRhLimit = getCropHumidityThreshold(crop);
  const humidityHigh = weather.humidityPct >= safeRhLimit;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5" aria-label="Live acoustic and weather monitoring">
      {/* Left: Night Acoustic Burst Detector */}
      <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Night Acoustic Burst Detector
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Listens for short high-frequency scratching or squeaking bursts while ignoring steady fan hum.
            </p>
          </div>

          <button
            type="button"
            onClick={() => (acoustic.listening ? stopMicrophone() : startMicrophone())}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              acoustic.listening
                ? 'bg-red-700 text-white hover:bg-red-800'
                : 'bg-emerald-700 text-white hover:bg-emerald-800'
            }`}
          >
            {acoustic.listening ? (
              <>
                <MicOff className="h-4 w-4" aria-hidden="true" />
                <span>Stop Listening</span>
              </>
            ) : (
              <>
                <Mic className="h-4 w-4" aria-hidden="true" />
                <span>Start Acoustic Watch</span>
              </>
            )}
          </button>
        </div>

        {micError && (
          <div
            role="status"
            className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900"
          >
            {micError}
          </div>
        )}

        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <canvas
            ref={canvasRef}
            data-testid="acoustic-canvas"
            width={640}
            height={148}
            className="h-[148px] w-full block"
          />
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4 text-xs">
          <div>
            <span className="text-slate-500 block">Mic Status</span>
            <span className="mt-0.5 font-semibold text-slate-900 block">
              {acoustic.listening ? 'Listening Live' : 'Standby (Ready)'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Bursts Flagged</span>
            <span className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums block">
              {acoustic.burstCount} {acoustic.lastBurstHz ? `(${acoustic.lastBurstHz} Hz)` : ''}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Hum Floor</span>
            <span className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums block">
              {Math.round(acoustic.baselineNoiseFloor)} dB eq
            </span>
          </div>
        </div>
      </div>

      {/* Right: Weather & Sensor Feed */}
      <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Weather &amp; Spoilage Check
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Tracks moisture conditions that favour mold and insects in {crop}.
              </p>
            </div>
            <ThermometerSun className="h-5 w-5 text-slate-400 shrink-0" aria-hidden="true" />
          </div>

          {weatherError && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {weatherError}
            </div>
          )}

          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="text-sm text-slate-600">Relative Humidity</span>
              <span
                className={`font-mono text-lg font-bold tabular-nums ${
                  humidityHigh ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {weather.humidityPct}% RH
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="text-sm text-slate-600">Ambient Temperature</span>
              <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                {weather.tempC}°C
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="text-sm text-slate-600">Safe Moisture Limit ({crop})</span>
              <span className="font-mono text-sm font-semibold text-slate-800 tabular-nums">
                Below {safeRhLimit}% RH
              </span>
            </div>

            {mode === 'sensor' && (
              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <Cpu className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  <span>ESP32 + DHT11 + PIR Feed</span>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    sensor.pirMotionDetected ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {sensor.pirMotionDetected ? 'PIR Triggered' : 'Connected · Clear'}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowManualWeather((prev) => !prev)}
              className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
            >
              <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showManualWeather ? 'Hide Manual Reading' : 'Adjust Room Hygrometer Manually'}</span>
            </button>

            <button
              type="button"
              onClick={onRefreshWeather}
              className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
            >
              Fetch Local Weather
            </button>
          </div>

          {showManualWeather && (
            <div className="mt-3 grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div>
                <label htmlFor="manual-temp" className="block text-xs font-medium text-slate-700">
                  Temp (°C)
                </label>
                <input
                  id="manual-temp"
                  type="number"
                  min={5}
                  max={50}
                  value={weather.tempC}
                  onChange={(e) => onManualWeatherChange(Number(e.target.value) || 25, weather.humidityPct)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="manual-humidity" className="block text-xs font-medium text-slate-700">
                  Humidity (%)
                </label>
                <input
                  id="manual-humidity"
                  type="number"
                  min={20}
                  max={100}
                  value={weather.humidityPct}
                  onChange={(e) => onManualWeatherChange(weather.tempC, Number(e.target.value) || 55)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
