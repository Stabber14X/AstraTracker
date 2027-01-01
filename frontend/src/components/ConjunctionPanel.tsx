'use client';

import React, { useState } from 'react';
import { AlertTriangle, Radar, RefreshCw, ShieldAlert } from 'lucide-react';
import { astraApi } from '@/lib/api';
import type { ConjunctionReport } from '@/types/astratracker';

interface ConjunctionPanelProps {
  report: ConjunctionReport | null;
  history: any[];
  onReportUpdated: (report: ConjunctionReport) => void;
}

function riskBadge(level: string) {
  switch (level) {
    case 'CRITICAL':
      return 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/50';
    case 'WARNING':
      return 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/50';
    case 'ADVISORY':
      return 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40';
    default:
      return 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30';
  }
}

export function ConjunctionPanel({
  report,
  history,
  onReportUpdated,
}: ConjunctionPanelProps) {
  const [lookahead, setLookahead] = useState(90);
  const [thresholdKm, setThresholdKm] = useState(350);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRunScan = async () => {
    setScanning(true);
    setError(null);
    try {
      const res = await astraApi.runConjunctionScan({
        lookaheadMinutes: lookahead,
        stepSeconds: 60,
        thresholdKm,
      });
      onReportUpdated(res.data.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conjunction scan failed');
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-cyan-500/20 bg-[#0b1326] p-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2 text-cyan-300">
            <Radar className="h-5 w-5" />
            <h2 className="text-base font-semibold">
              Space Situational Awareness (SSA) — 3D ECI Conjunction Screening
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Propagates all tracked orbital objects simultaneously in Earth-Centered Inertial (ECI) space to detect Time of Closest Approach (TCA), minimum Euclidean separation, and relative impact velocity. Flagged events publish to RabbitMQ (<code className="text-cyan-300">alerts.conjunction.detected</code>).
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-slate-400">
              Lookahead (min)
            </label>
            <input
              type="number"
              min={10}
              max={360}
              value={lookahead}
              onChange={(e) => setLookahead(Number(e.target.value))}
              className="mt-1 w-24 rounded-lg border border-slate-700 bg-[#060c1a] px-2.5 py-1.5 text-xs font-mono-tabular text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-slate-400">
              Threshold (km)
            </label>
            <input
              type="number"
              min={5}
              max={5000}
              value={thresholdKm}
              onChange={(e) => setThresholdKm(Number(e.target.value))}
              className="mt-1 w-24 rounded-lg border border-slate-700 bg-[#060c1a] px-2.5 py-1.5 text-xs font-mono-tabular text-slate-100"
            />
          </div>
          <button
            type="button"
            disabled={scanning}
            onClick={handleRunScan}
            className="flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
            {scanning ? 'Propagating...' : 'Run Protected ECI Scan'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Summary KPIs */}
      {report && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
            <div className="text-[11px] text-slate-400">Objects / Pairs Evaluated</div>
            <div className="mt-1 text-xl font-bold font-mono-tabular text-slate-100">
              {report.objectsEvaluated}{' '}
              <span className="text-sm font-normal text-cyan-400">
                / {report.pairsEvaluated.toLocaleString()} pairs
              </span>
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
            <div className="text-[11px] text-slate-400">Closest Approach Detected</div>
            <div className="mt-1 text-xl font-bold font-mono-tabular text-amber-300">
              {report.closestApproach
                ? `${report.closestApproach.minSeparationKm.toLocaleString()} km`
                : 'N/A'}
            </div>
            {report.closestApproach && (
              <div className="mt-0.5 truncate text-[10px] text-slate-400">
                {report.closestApproach.primaryName} ↔{' '}
                {report.closestApproach.secondaryName}
              </div>
            )}
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
            <div className="text-[11px] text-slate-400">
              Flagged Within {report.thresholdKm} km
            </div>
            <div className="mt-1 text-xl font-bold font-mono-tabular text-cyan-300">
              {report.flaggedConjunctions.length}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
            <div className="text-[11px] text-slate-400">Last Screen Epoch</div>
            <div className="mt-1 text-xs font-semibold font-mono-tabular text-slate-200">
              {new Date(report.scannedAt).toUTCString().replace('GMT', 'UTC')}
            </div>
          </div>
        </div>
      )}

      {/* Closest Approaches Table */}
      <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <ShieldAlert className="h-4 w-4 text-amber-400" />
            Closest Orbital Encounters (Next {report?.lookaheadMinutes ?? 90} min)
          </h3>
          <span className="text-[11px] text-slate-400">
            Sorted by Minimum 3D ECI Separation
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-3">Primary Object</th>
                <th className="py-2 pr-3">Secondary Object</th>
                <th className="py-2 pr-3">Current Sep (km)</th>
                <th className="py-2 pr-3">Min Sep @ TCA</th>
                <th className="py-2 pr-3">Rel Velocity</th>
                <th className="py-2 pr-3">Predicted TCA (UTC)</th>
                <th className="py-2">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono-tabular">
              {(report?.topClosestPairs ?? []).map((p) => (
                <tr key={p.id} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-3 text-slate-100">
                    {p.primaryName}{' '}
                    <span className="text-[10px] text-slate-500">
                      #{p.primaryNoradId}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-200">
                    {p.secondaryName}{' '}
                    <span className="text-[10px] text-slate-500">
                      #{p.secondaryNoradId}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-300">
                    {p.currentSeparationKm.toLocaleString()}
                  </td>
                  <td className="py-2.5 pr-3 font-semibold text-amber-300">
                    {p.minSeparationKm.toLocaleString()} km
                  </td>
                  <td className="py-2.5 pr-3 text-cyan-300">
                    {p.relativeVelocityKmS.toFixed(2)} km/s
                  </td>
                  <td className="py-2.5 pr-3 text-slate-400">
                    {new Date(p.tcaIso).toISOString().slice(11, 19)}Z
                  </td>
                  <td className="py-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${riskBadge(
                        p.riskLevel,
                      )}`}
                    >
                      {p.riskLevel}
                    </span>
                  </td>
                </tr>
              ))}
              {(!report || report.topClosestPairs.length === 0) && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    No orbital pairs available yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Persisted SQLite Alert History */}
      {history.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-200">
            <AlertTriangle className="h-4 w-4 text-cyan-400" />
            Persisted SQLite Conjunction Alert Audit Log ({history.length})
          </h3>
          <div className="grid gap-2 md:grid-cols-2">
            {history.slice(0, 8).map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#070d1c] px-3 py-2 text-xs"
              >
                <div className="truncate">
                  <span className="font-semibold text-slate-100">
                    {h.primaryName}
                  </span>{' '}
                  ↔{' '}
                  <span className="text-slate-300">{h.secondaryName}</span>
                  <div className="text-[10px] font-mono-tabular text-slate-500">
                    TCA {String(h.tcaIso).slice(0, 19)}Z • v_rel{' '}
                    {h.relativeVelocityKmS} km/s
                  </div>
                </div>
                <div className="ml-3 text-right font-mono-tabular">
                  <div className="font-bold text-amber-300">
                    {Number(h.separationKm).toFixed(1)} km
                  </div>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${riskBadge(
                      h.riskLevel,
                    )}`}
                  >
                    {h.riskLevel}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
