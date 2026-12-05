import React, { useState } from 'react';
import { Check, IndianRupee, PackageCheck } from 'lucide-react';
import type { IncidentRecord } from '../types';
import { estimateSavings } from '../utils/riskEngine';

interface HistorySavingsViewProps {
  incidents: IncidentRecord[];
  onResolveIncident: (id: string) => void;
}

export const HistorySavingsView: React.FC<HistorySavingsViewProps> = ({
  incidents,
  onResolveIncident,
}) => {
  const [filter, setFilter] = useState<'all' | 'active' | 'resolved'>('all');
  const totals = estimateSavings(incidents);

  const filtered = incidents.filter((item) => {
    if (filter === 'active') return !item.resolved;
    if (filter === 'resolved') return item.resolved;
    return true;
  });

  return (
    <section aria-label="Alert history and cost-saved log" className="space-y-5">
      {/* Savings Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
            <span>Estimated Money Saved</span>
            <IndianRupee className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-emerald-800 tabular-nums">
            ₹{totals.totalMoneySavedInr.toLocaleString('en-IN')}
          </div>
          <p className="mt-1 text-xs text-emerald-900/80">
            Compared to recurring chemical fumigation &amp; pest loss
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Grain Protected</span>
            <PackageCheck className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
            {totals.totalGrainSavedKg} kg
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Saved through early moisture &amp; rodent alerts
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-semibold text-slate-600">Alerts Addressed</div>
          <div className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
            {totals.resolvedCount} / {incidents.length}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Low-cost preventive actions completed
          </p>
        </div>
      </div>

      {/* Tabular Alert Log */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-5 border-b border-slate-200">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Alert History &amp; Cost-Saved Log
            </h2>
            <p className="text-xs text-slate-600">
              Timestamped detections and savings logged for your storage zone.
            </p>
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start sm:self-auto">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'active', label: 'Active' },
                { id: 'resolved', label: 'Resolved' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-600">
            No alerts match this filter yet. Trigger a check or monitor at night to log events.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Trigger &amp; Reason</th>
                  <th className="py-3 px-4 text-right">Risk Score</th>
                  <th className="py-3 px-4 text-right">Grain Saved</th>
                  <th className="py-3 px-4 text-right">Est. Saved</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {row.timestamp}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{row.triggerType}</div>
                      <div className="text-xs text-slate-600">{row.reason}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          row.riskLevel === 'High Risk'
                            ? 'text-red-700'
                            : row.riskLevel === 'Watch'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {row.riskScore}/100 ({row.riskLevel})
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                      {row.grainSavedKg} kg
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-800 tabular-nums whitespace-nowrap">
                      ₹{row.moneySavedInr.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {row.resolved ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Resolved</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onResolveIncident(row.id)}
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                        >
                          Mark Fixed
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
