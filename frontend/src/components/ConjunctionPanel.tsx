'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Crosshair,
  Radar,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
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
      return 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40';
    default:
      return 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30';
  }
}

function riskBarColor(level: string) {
  switch (level) {
    case 'CRITICAL':
      return 'bg-rose-500';
    case 'WARNING':
      return 'bg-amber-400';
    case 'ADVISORY':
      return 'bg-sky-400';
    default:
      return 'bg-emerald-400';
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

  const maxSepLog = Math.log10(
    Math.max(
      1000,
      ...(report?.topClosestPairs.map((p) => p.minSeparationKm) ?? [1000]),
    ) + 10,
  );
  const thresholdPct = Math.min(
    96,
    Math.max(8, (Math.log10(Math.max(1, report?.thresholdKm ?? thresholdKm) + 1) / maxSepLog) * 100),
  );

  return (
    <div className="space-y-4">
      {/* Mission Control Header & Screening Controls */}
      <div className="hud-panel flex flex-col justify-between gap-4 rounded-xl p-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-500/10 text-amber-300">
              <Radar className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Space Situational Awareness — 3D ECI Conjunction Screening
              </h2>
              <p className="text-[11px] text-slate-400">
                Simultaneous pairwise SGP4 propagation in Earth-Centered Inertial (ECI) coordinates · Alerts stream via AMQP{' '}
                <code className="font-mono-tabular text-sky-300">
                  alerts.conjunction.detected
                </code>
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <div>
            <label className="block font-mono-tabular text-[9px] uppercase tracking-widest text-slate-400">
              Lookahead (min)
            </label>
            <input
              type="number"
              min={10}
              max={360}
              value={lookahead}
              onChange={(e) => setLookahead(Number(e.target.value))}
              className="mt-1 w-24 rounded-lg border border-white/[0.1] bg-[#060912] px-2.5 py-1.5 font-mono-tabular text-xs text-slate-100 focus:border-sky-400/60 focus:outline-none"
            />
          </div>
          <div>
            <label className="block font-mono-tabular text-[9px] uppercase tracking-widest text-slate-400">
              Threshold (km)
            </label>
            <input
              type="number"
              min={5}
              max={5000}
              value={thresholdKm}
              onChange={(e) => setThresholdKm(Number(e.target.value))}
              className="mt-1 w-24 rounded-lg border border-white/[0.1] bg-[#060912] px-2.5 py-1.5 font-mono-tabular text-xs text-slate-100 focus:border-sky-400/60 focus:outline-none"
            />
          </div>
          <button
            type="button"
            disabled={scanning}
            onClick={handleRunScan}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-sky-400 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
            {scanning ? 'Propagating ECI...' : 'Run Protected ECI Scan'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Telemetry Summary KPIs */}
      {report && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="hud-panel rounded-xl border-t-2 border-t-sky-400/60 p-4">
            <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-slate-400">
              Catalog Screening Volume
            </div>
            <div className="mt-1.5 font-mono-tabular text-xl font-bold text-slate-100">
              {report.objectsEvaluated}{' '}
              <span className="text-xs font-normal text-sky-300">
                / {report.pairsEvaluated.toLocaleString()} pairs
              </span>
            </div>
            <div className="mt-1 text-[10px] text-slate-500">
              Step Δt = {report.stepSeconds}s over {report.lookaheadMinutes} min
            </div>
          </div>

          <div className="hud-panel rounded-xl border-t-2 border-t-amber-400/70 p-4">
            <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-slate-400">
              Minimum Predicted Miss Distance
            </div>
            <div className="mt-1.5 font-mono-tabular text-xl font-bold text-amber-300">
              {report.closestApproach
                ? `${report.closestApproach.minSeparationKm.toLocaleString()} km`
                : 'N/A'}
            </div>
            {report.closestApproach && (
              <div className="mt-1 truncate font-mono-tabular text-[10px] text-slate-400">
                {report.closestApproach.primaryName} ↔{' '}
                {report.closestApproach.secondaryName}
              </div>
            )}
          </div>

          <div className="hud-panel rounded-xl border-t-2 border-t-rose-400/60 p-4">
            <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-slate-400">
              Flagged Within {report.thresholdKm} km
            </div>
            <div className="mt-1.5 flex items-baseline gap-2 font-mono-tabular">
              <span className="text-xl font-bold text-white">
                {report.flaggedConjunctions.length}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                  report.flaggedConjunctions.length > 0
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-emerald-500/15 text-emerald-300'
                }`}
              >
                {report.flaggedConjunctions.length > 0 ? 'ALERT ACTIVE' : 'ALL CLEAR'}
              </span>
            </div>
            <div className="mt-1 text-[10px] text-slate-500">
              Screening corridor envelope
            </div>
          </div>

          <div className="hud-panel rounded-xl border-t-2 border-t-emerald-400/50 p-4">
            <div className="flex items-center gap-1 font-mono-tabular text-[10px] uppercase tracking-wider text-slate-400">
              <Clock className="h-3 w-3 text-slate-500" />
              Last ECI Screen Epoch
            </div>
            <div className="mt-1.5 font-mono-tabular text-xs font-semibold text-slate-200">
              {new Date(report.scannedAt).toUTCString().replace('GMT', 'UTC')}
            </div>
            <div className="mt-1 inline-flex items-center gap-1 text-[10px] text-emerald-300/90">
              <ShieldCheck className="h-3 w-3" />
              SGP4 Pairwise Solver Nominal
            </div>
          </div>
        </div>
      )}

      {/* Logarithmic Proximity Corridor Visualizer */}
      {report && report.topClosestPairs.length > 0 && (
        <div className="hud-panel rounded-xl p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Crosshair className="h-4 w-4 text-sky-400" />
              <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-200">
                Encounter Proximity Corridor (Logarithmic 3D Miss Distance Scale)
              </h3>
            </div>
            <span className="font-mono-tabular text-[10px] text-slate-400">
              Screening Threshold Marker: {report.thresholdKm} km
            </span>
          </div>

          <div className="space-y-2">
            {report.topClosestPairs.slice(0, 6).map((p) => {
              const pct = Math.min(
                98,
                Math.max(4, (Math.log10(Math.max(1, p.minSeparationKm) + 1) / maxSepLog) * 100),
              );
              return (
                <div
                  key={p.id}
                  className="grid items-center gap-3 sm:grid-cols-[240px_1fr_110px]"
                >
                  <div className="truncate font-mono-tabular text-[11px] text-slate-200">
                    <span className="font-semibold text-white">{p.primaryName}</span>{' '}
                    <span className="text-slate-500">↔</span>{' '}
                    <span className="text-slate-300">{p.secondaryName}</span>
                  </div>
                  <div className="relative h-5 rounded-md hud-inset">
                    {/* Threshold vertical reference line */}
                    <div
                      className="absolute bottom-0 top-0 z-10 w-px border-l border-dashed border-amber-400/70"
                      style={{ left: `${thresholdPct}%` }}
                      title={`Threshold: ${report.thresholdKm} km`}
                    />
                    {/* Danger zone tint left of threshold */}
                    <div
                      className="absolute bottom-0 left-0 top-0 rounded-l-md bg-rose-500/[0.06]"
                      style={{ width: `${thresholdPct}%` }}
                    />
                    {/* Separation bar */}
                    <div
                      className={`absolute bottom-1 left-1 top-1 rounded opacity-80 ${riskBarColor(
                        p.riskLevel,
                      )}`}
                      style={{ width: `calc(${pct}% - 4px)` }}
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2 font-mono-tabular text-[11px]">
                    <span className="font-semibold text-amber-300">
                      {p.minSeparationKm.toLocaleString()} km
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Closest Approaches High-Density Table */}
      <div className="hud-panel overflow-hidden rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3">
          <h3 className="flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-wider text-slate-200">
            <ShieldAlert className="h-4 w-4 text-amber-400" />
            Closest Orbital Encounters (Next {report?.lookaheadMinutes ?? 90} min)
          </h3>
          <span className="font-mono-tabular text-[10px] text-slate-400">
            SORTED BY MINIMUM 3D ECI SEPARATION
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.07] bg-[#070b13] text-[10px] uppercase tracking-wider text-slate-400">
                <th className="px-4 py-2.5">Primary Object</th>
                <th className="px-3 py-2.5">Secondary Object</th>
                <th className="px-3 py-2.5">Current Sep</th>
                <th className="px-3 py-2.5">Min Sep @ TCA</th>
                <th className="px-3 py-2.5">Rel Velocity</th>
                <th className="px-3 py-2.5">Predicted TCA (UTC)</th>
                <th className="px-4 py-2.5 text-right">Risk Class</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] font-mono-tabular text-[11px]">
              {(report?.topClosestPairs ?? []).map((p) => {
                const velPct = Math.min(100, (p.relativeVelocityKmS / 15) * 100);
                return (
                  <tr
                    key={p.id}
                    className="transition hover:bg-white/[0.03] odd:bg-white/[0.01]"
                  >
                    <td className="px-4 py-2.5 text-slate-100">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-4 w-0.5 rounded-full ${riskBarColor(p.riskLevel)}`}
                        />
                        <span className="font-semibold">{p.primaryName}</span>
                        <span className="text-[10px] text-slate-500">
                          #{p.primaryNoradId}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-200">
                      {p.secondaryName}{' '}
                      <span className="text-[10px] text-slate-500">
                        #{p.secondaryNoradId}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-300">
                      {p.currentSeparationKm.toLocaleString()} km
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-amber-300">
                      {p.minSeparationKm.toLocaleString()} km
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sky-300">
                          {p.relativeVelocityKmS.toFixed(2)} km/s
                        </span>
                        <div className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-white/[0.07] md:block">
                          <div
                            className="h-full rounded-full bg-sky-400"
                            style={{ width: `${velPct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-400">
                      {new Date(p.tcaIso).toISOString().slice(11, 19)}Z
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${riskBadge(
                          p.riskLevel,
                        )}`}
                      >
                        {p.riskLevel}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {(!report || report.topClosestPairs.length === 0) && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center font-sans text-xs text-slate-500"
                  >
                    No orbital pairs available yet. Run an ECI screening pass to populate encounters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Persisted SQLite Audit Log */}
      {history.length > 0 && (
        <div className="hud-panel rounded-xl p-4">
          <h3 className="mb-3 flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-wider text-slate-200">
            <AlertTriangle className="h-4 w-4 text-sky-400" />
            Persisted SQLite Conjunction Alert Audit Log ({history.length})
          </h3>
          <div className="grid gap-2 md:grid-cols-2">
            {history.slice(0, 8).map((h) => (
              <div
                key={h.id}
                className="hud-inset flex items-center justify-between rounded-lg px-3 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-slate-100">
                    {h.primaryName}{' '}
                    <span className="font-normal text-slate-500">↔</span>{' '}
                    <span className="text-slate-300">{h.secondaryName}</span>
                  </div>
                  <div className="mt-0.5 font-mono-tabular text-[10px] text-slate-500">
                    TCA {String(h.tcaIso).slice(0, 19).replace('T', ' ')}Z · v_rel{' '}
                    {h.relativeVelocityKmS} km/s
                  </div>
                </div>
                <div className="ml-3 shrink-0 text-right font-mono-tabular">
                  <div className="font-bold text-amber-300">
                    {Number(h.separationKm).toFixed(1)} km
                  </div>
                  <span
                    className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[9px] font-semibold ${riskBadge(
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
