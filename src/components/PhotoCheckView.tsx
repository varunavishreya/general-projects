import React, { useRef, useState } from 'react';
import { AlertTriangle, Camera, CheckCircle2, OctagonAlert, ShieldCheck, Upload } from 'lucide-react';
import type { CropType, PhotoInspectionResult } from '../types';
import { compressImageForUpload } from '../utils/imageCompress';

interface PhotoCheckViewProps {
  crop: CropType;
  zoneName: string;
  lastResult: PhotoInspectionResult | null;
  onPhotoAnalyzed: (result: PhotoInspectionResult) => void;
}

const SAMPLE_CARDS = [
  {
    id: 'damaged-corner',
    title: 'Sample: Chewed Sack & Damp Wall',
    subtitle: 'Test how GuardTheFarm flags gnaw marks, droppings & dampness',
    imageUrl: '/samples/damaged-corner.jpg',
  },
  {
    id: 'clean-sack',
    title: 'Sample: Dry Sacks on Wooden Pallet',
    subtitle: 'Test a clean, well-ventilated storage stack',
    imageUrl: '/samples/clean-sack.jpg',
  },
];

export const PhotoCheckView: React.FC<PhotoCheckViewProps> = ({
  crop,
  zoneName,
  lastResult,
  onPhotoAnalyzed,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runInspection = async (payload: {
    imageBase64?: string;
    mimeType?: string;
    sampleId?: string;
    previewSrc: string;
  }) => {
    setLoading(true);
    setError(null);
    setPreviewUrl(payload.previewSrc);

    try {
      const res = await fetch('/api/inspect-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: payload.imageBase64,
          mimeType: payload.mimeType,
          sampleId: payload.sampleId,
          crop,
          zoneName,
        }),
      });

      const data = (await res.json()) as PhotoInspectionResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not inspect photo.');
      }

      onPhotoAnalyzed(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze photo right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    try {
      const compressed = await compressImageForUpload(file);
      await runInspection({
        imageBase64: compressed.dataUrl,
        mimeType: compressed.mimeType,
        previewSrc: compressed.dataUrl,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not prepare image for upload.');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <section aria-label="Photo check for sacks and corners" className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Photo Check for Sacks &amp; Corners
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Take or upload a photo of a grain bag or wall corner to detect gnaw marks, droppings, or damp patches. Photos are automatically resized for fast upload.
            </p>
          </div>

          <div className="shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="sr-only"
              id="sack-photo-upload"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Upload Storage Photo</span>
            </button>
          </div>
        </div>

        {/* Sample quick-test photos */}
        <div className="mt-5 pt-5 border-t border-slate-100">
          <span className="block text-xs font-semibold text-slate-700 mb-3">
            Or run a live AI inspection on a sample storage photo:
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {SAMPLE_CARDS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                disabled={loading}
                onClick={() =>
                  runInspection({
                    sampleId: sample.id,
                    previewSrc: sample.imageUrl,
                  })
                }
                className="flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left transition-colors hover:border-emerald-700 hover:bg-emerald-50/40 disabled:opacity-50 cursor-pointer"
              >
                <img
                  src={sample.imageUrl}
                  alt={sample.title}
                  referrerPolicy="no-referrer"
                  className="h-20 w-28 rounded-lg object-cover shrink-0 bg-slate-200"
                />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900">{sample.title}</div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">{sample.subtitle}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Analysis Result Area */}
      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-6" aria-busy="true">
          <div className="flex items-center gap-3 text-sm font-semibold text-slate-800">
            <Camera className="h-5 w-5 text-emerald-700 animate-pulse" aria-hidden="true" />
            <span>Inspecting grain sacks and walls for pest or moisture signs...</span>
          </div>
          <div className="mt-4 h-3 w-2/3 rounded bg-slate-100" />
          <div className="mt-2 h-3 w-1/2 rounded bg-slate-100" />
        </div>
      )}

      {!loading && lastResult && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {previewUrl && (
              <div className="lg:col-span-5">
                <img
                  src={previewUrl}
                  alt={lastResult.imageLabel || 'Inspected storage room photo'}
                  referrerPolicy="no-referrer"
                  className="w-full rounded-xl border border-slate-200 object-cover max-h-[320px]"
                />
                <p className="mt-2 text-xs text-slate-500 tabular-nums">
                  Inspected at {lastResult.analyzedAt} · {lastResult.imageLabel}
                </p>
              </div>
            )}

            <div className={previewUrl ? 'lg:col-span-7 space-y-4' : 'lg:col-span-12 space-y-4'}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Visual Inspection Report
                </h3>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold ${
                    lastResult.status === 'High Risk'
                      ? 'bg-red-700 text-white'
                      : lastResult.status === 'Watch'
                        ? 'bg-amber-600 text-white'
                        : 'bg-emerald-700 text-white'
                  }`}
                >
                  {lastResult.status === 'High Risk' ? (
                    <OctagonAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : lastResult.status === 'Watch' ? (
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{lastResult.status}</span>
                </span>
              </div>

              <p className="text-sm text-slate-800 leading-relaxed">{lastResult.summary}</p>

              {lastResult.findings.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-700">Detected Signs</h4>
                  <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {lastResult.findings.map((finding, idx) => (
                      <li key={idx} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                        <div>
                          <span className="font-semibold text-slate-900">{finding.issue}</span>
                          <span className="text-slate-500"> · {finding.area}</span>
                        </div>
                        <span className="font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {finding.severity} ({finding.confidencePct}%)
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {lastResult.recommendedSteps.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-700">Immediate Low-Cost Steps</h4>
                  <ul className="space-y-1.5">
                    {lastResult.recommendedSteps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                        <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
