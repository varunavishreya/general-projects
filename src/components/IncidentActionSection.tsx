import React, { useState } from 'react';
import { CheckCircle2, Circle, Sparkles, Volume2, VolumeX } from 'lucide-react';
import type { ChecklistStep, RiskAssessment } from '../types';

interface IncidentActionSectionProps {
  assessment: RiskAssessment;
  triggerLabel: string;
  alertTimestamp: string;
  aiDiagnosis: string | null;
  aiLoading: boolean;
  checklist: ChecklistStep[];
  completedIds: Record<string, boolean>;
  onToggleStep: (step: ChecklistStep) => void;
  onAskAiDiagnosis: () => void;
}

export const IncidentActionSection: React.FC<IncidentActionSectionProps> = ({
  assessment,
  triggerLabel,
  alertTimestamp,
  aiDiagnosis,
  aiLoading,
  checklist,
  completedIds,
  onToggleStep,
  onAskAiDiagnosis,
}) => {
  const [speaking, setSpeaking] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  const spokenSummary = `${assessment.level} alert. Risk score ${assessment.score} out of 100. ${
    aiDiagnosis || assessment.headlineReason
  } Recommended first step: ${checklist[0]?.title || 'Keep storage sacks dry and elevated.'}`;

  const handleVoiceReadout = () => {
    setSpeechNotice(null);
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeechNotice('Voice readout is not supported in this browser.');
      return;
    }

    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(spokenSummary);
    const voices = window.speechSynthesis.getVoices();
    const indianEnglish =
      voices.find((v) => v.lang.toLowerCase() === 'en-in') ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    if (indianEnglish) {
      utterance.voice = indianEnglish;
    }
    utterance.lang = 'en-IN';
    utterance.rate = 0.95;

    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => {
      setSpeaking(false);
      setSpeechNotice('Could not play voice readout on this device.');
    };

    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const completedCount = checklist.filter((s) => completedIds[s.id]).length;

  const bannerColors =
    assessment.level === 'High Risk'
      ? 'border-red-200 bg-red-50/60'
      : assessment.level === 'Watch'
        ? 'border-amber-200 bg-amber-50/60'
        : 'border-slate-200 bg-white';

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5" aria-label="Incident alert and preventive checklist">
      {/* Incident Alert Card */}
      <div className={`lg:col-span-5 rounded-xl border p-5 sm:p-6 flex flex-col justify-between ${bannerColors}`}>
        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Incident Alert &amp; Diagnosis
              </h2>
              <p className="mt-1 text-xs text-slate-600 tabular-nums">
                {alertTimestamp} · {triggerLabel} · {assessment.confidencePct}% confidence
              </p>
            </div>
          </div>

          <p className="mt-4 text-sm font-medium text-slate-900 leading-relaxed">
            {assessment.headlineReason}
          </p>

          {aiDiagnosis && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-white p-3.5">
              <div className="text-xs font-semibold text-emerald-800 mb-1">
                AI Plain-English Fix
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">{aiDiagnosis}</p>
            </div>
          )}

          {/* Score breakdown */}
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-200/80 pt-3 text-xs text-slate-600 tabular-nums">
            <div>Acoustic Burst: +{assessment.breakdown.acousticPoints}</div>
            <div>Weather/Humidity: +{assessment.breakdown.weatherPoints}</div>
            <div>PIR Motion: +{assessment.breakdown.pirPoints}</div>
            <div>Photo Check: +{assessment.breakdown.photoPoints}</div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleVoiceReadout}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer"
          >
            {speaking ? (
              <>
                <VolumeX className="h-4 w-4" aria-hidden="true" />
                <span>Stop Reading</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>Read Alert Aloud</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onAskAiDiagnosis}
            disabled={aiLoading}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <span>{aiLoading ? 'Analyzing...' : 'Get AI Summary'}</span>
          </button>
        </div>

        {speechNotice && (
          <p className="mt-2 text-xs text-amber-800">{speechNotice}</p>
        )}
      </div>

      {/* Plain-English Action Guide Checklist */}
      <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Plain-English Action Guide
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Simple, low-cost steps mapped to what was detected. Tick off each completed fix.
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-emerald-800 tabular-nums whitespace-nowrap">
            {completedCount} / {checklist.length} done
          </span>
        </div>

        <ul className="mt-4 divide-y divide-slate-100">
          {checklist.map((step) => {
            const done = Boolean(completedIds[step.id]);
            return (
              <li key={step.id} className="py-3.5 first:pt-1 last:pb-1">
                <button
                  type="button"
                  onClick={() => onToggleStep(step)}
                  aria-pressed={done}
                  className="flex w-full items-start gap-3 text-left min-h-[44px] cursor-pointer group"
                >
                  <span className="mt-0.5 shrink-0 text-emerald-700">
                    {done ? (
                      <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Circle className="h-5 w-5 text-slate-400 group-hover:text-emerald-700" aria-hidden="true" />
                    )}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span
                        className={`text-sm font-semibold ${
                          done ? 'line-through text-slate-500' : 'text-slate-900'
                        }`}
                      >
                        {step.title}
                      </span>
                      <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        Est. {step.costEstimate}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">{step.detail}</p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};
