'use client';

import React, { useMemo } from 'react';
import { ExternalLink, Flame, Orbit, Sparkles } from 'lucide-react';
import type { NeoFeedReport } from '@/types/astratracker';

interface NasaNeoPanelProps {
  report: NeoFeedReport | null;
  loading: boolean;
  onRefresh: () => void;
}

export function NasaNeoPanel({
  report,
  loading,
  onRefresh,
}: NasaNeoPanelProps) {
  const scatter = useMemo(() => {
    const objs = report?.objects ?? [];
    if (objs.length === 0) return { points: [], maxLd: 50, maxDiam: 500 };
    const maxLd = Math.max(20, ...objs.map((o) => o.missDistanceLunar));
    const maxDiam = Math.max(100, ...objs.map((o) => o.estimatedDiameterMaxM));
    return {
      maxLd,
      maxDiam,
      points: objs.slice(0, 45).map((o) => {
        const x = 60 + (o.missDistanceLunar / maxLd) * 680;
        const y = 210 - (Math.log10(Math.max(1, o.estimatedDiameterMeanM)) / Math.log10(maxDiam + 10)) * 175;
        const r = Math.min(13, Math.max(4, Math.log10(Math.max(0.01, o.kineticEnergyMegatonsTnt) * 100 + 1) * 3.2));
        return { obj: o, x, y, r };
      }),
    };
  }, [report]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-cyan-500/20 bg-[#0b1326] p-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-amber-300">
            <Orbit className="h-5 w-5" />
            <h2 className="text-base font-semibold">
              NASA NeoWs — Near-Earth Asteroid Close Approaches & Kinetic Risk
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Live data from <code className="text-cyan-300">api.nasa.gov/neo/rest/v1/feed</code> enriched with bulk stony-body mass (ρ = 2600 kg/m³), impact kinetic energy (Megatons TNT), and composite Hazard Attention Index.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {report && (
            <span
              className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                report.liveApiUsed
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40'
                  : 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/40'
              }`}
            >
              {report.liveApiUsed ? 'LIVE NASA API' : 'CACHED / MODEL FALLBACK'}
            </span>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="rounded-lg border border-cyan-400/30 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-50"
          >
            {loading ? 'Querying NASA...' : 'Refresh NeoWs'}
          </button>
        </div>
      </div>

      {report && (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
              <div className="text-[11px] text-slate-400">
                Tracked Approaches ({report.startDate} → {report.endDate})
              </div>
              <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-100">
                {report.totalCount}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
              <div className="text-[11px] text-slate-400">
                Potentially Hazardous (PHA)
              </div>
              <div className="mt-1 text-2xl font-bold font-mono-tabular text-rose-400">
                {report.potentiallyHazardousCount}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
              <div className="text-[11px] text-slate-400">Closest Flyby</div>
              <div className="mt-1 text-lg font-bold font-mono-tabular text-cyan-300">
                {report.closestApproach
                  ? `${report.closestApproach.missDistanceLunar} LD`
                  : 'N/A'}
              </div>
              {report.closestApproach && (
                <div className="truncate text-[10px] text-slate-400">
                  {report.closestApproach.name} (
                  {(report.closestApproach.missDistanceKm / 1e6).toFixed(2)}M km)
                </div>
              )}
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
              <div className="text-[11px] text-slate-400">
                Peak Kinetic Energy
              </div>
              <div className="mt-1 text-lg font-bold font-mono-tabular text-amber-300">
                {report.highestEnergyObject
                  ? `${report.highestEnergyObject.kineticEnergyMegatonsTnt.toLocaleString()} MT`
                  : 'N/A'}
              </div>
              {report.highestEnergyObject && (
                <div className="truncate text-[10px] text-slate-400">
                  {report.highestEnergyObject.name} (~
                  {report.highestEnergyObject.estimatedDiameterMeanM}m)
                </div>
              )}
            </div>
          </div>

          {/* Interactive Scatter Chart: Miss Distance (LD) vs Log Diameter (m) */}
          <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
                <Sparkles className="h-4 w-4" />
                Miss Distance (Lunar Distances) vs. Mean Diameter (Log Scale) — Bubble Radius = Kinetic Energy
              </h3>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="flex items-center gap-1 text-rose-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> PHA
                </span>
                <span className="flex items-center gap-1 text-cyan-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-cyan-400" /> Non-PHA
                </span>
              </div>
            </div>

            <svg viewBox="0 0 780 245" className="h-auto w-full">
              <rect
                x={55}
                y={15}
                width={700}
                height={200}
                rx={6}
                fill="#060c1a"
                stroke="rgba(148,163,184,0.16)"
              />
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const x = 60 + frac * 680;
                const ldVal = (frac * scatter.maxLd).toFixed(0);
                return (
                  <g key={frac}>
                    <line
                      x1={x}
                      y1={15}
                      x2={x}
                      y2={215}
                      stroke="rgba(148,163,184,0.1)"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={x - 10}
                      y={232}
                      fill="#94a3b8"
                      fontSize={10}
                      className="font-mono-tabular"
                    >
                      {ldVal} LD
                    </text>
                  </g>
                );
              })}

              <text
                x={12}
                y={30}
                fill="#94a3b8"
                fontSize={9}
                className="font-mono-tabular"
              >
                Large
              </text>
              <text
                x={12}
                y={210}
                fill="#94a3b8"
                fontSize={9}
                className="font-mono-tabular"
              >
                Small
              </text>

              {scatter.points.map(({ obj, x, y, r }) => (
                <g key={obj.id}>
                  <circle
                    cx={x}
                    cy={y}
                    r={r}
                    fill={
                      obj.isPotentiallyHazardous
                        ? 'rgba(244, 63, 94, 0.65)'
                        : 'rgba(34, 211, 238, 0.55)'
                    }
                    stroke={obj.isPotentiallyHazardous ? '#fda4af' : '#67e8f9'}
                    strokeWidth={1}
                  >
                    <title>
                      {`${obj.name} | Miss: ${obj.missDistanceLunar} LD | Diam: ${obj.estimatedDiameterMeanM} m | Energy: ${obj.kineticEnergyMegatonsTnt} MT TNT`}
                    </title>
                  </circle>
                </g>
              ))}
            </svg>
          </div>

          {/* NEO Data Table */}
          <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Flame className="h-4 w-4 text-amber-400" />
              Approaching Near-Earth Objects (Sorted by Closest Approach)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="py-2 pr-3">Designation</th>
                    <th className="py-2 pr-3">Approach UTC</th>
                    <th className="py-2 pr-3">Miss Dist (LD / km)</th>
                    <th className="py-2 pr-3">Rel Vel</th>
                    <th className="py-2 pr-3">Mean Diam</th>
                    <th className="py-2 pr-3">Kinetic Energy</th>
                    <th className="py-2 pr-3">Hazard Score</th>
                    <th className="py-2">JPL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono-tabular">
                  {report.objects.slice(0, 30).map((o) => (
                    <tr key={o.id} className="hover:bg-slate-800/30">
                      <td className="py-2 pr-3 font-semibold text-slate-100">
                        {o.name}
                        {o.isPotentiallyHazardous && (
                          <span className="ml-2 rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] text-rose-300 ring-1 ring-rose-500/40">
                            PHA
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-3 text-slate-400">
                        {o.closeApproachDateFull}
                      </td>
                      <td className="py-2 pr-3">
                        <span className="font-semibold text-cyan-300">
                          {o.missDistanceLunar} LD
                        </span>{' '}
                        <span className="text-[10px] text-slate-500">
                          ({(o.missDistanceKm / 1e6).toFixed(2)}M km)
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-slate-200">
                        {o.relativeVelocityKmS} km/s
                      </td>
                      <td className="py-2 pr-3 text-slate-300">
                        {o.estimatedDiameterMeanM} m
                      </td>
                      <td className="py-2 pr-3 text-amber-300">
                        {o.kineticEnergyMegatonsTnt < 0.01
                          ? `${(o.kineticEnergyMegatonsTnt * 1000).toFixed(1)} kT`
                          : `${o.kineticEnergyMegatonsTnt.toFixed(2)} MT`}
                      </td>
                      <td className="py-2 pr-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className={`h-full ${
                                o.hazardIndexScore >= 60
                                  ? 'bg-rose-500'
                                  : o.hazardIndexScore >= 35
                                    ? 'bg-amber-400'
                                    : 'bg-cyan-400'
                              }`}
                              style={{ width: `${o.hazardIndexScore}%` }}
                            />
                          </div>
                          <span className="text-[11px] text-slate-300">
                            {o.hazardIndexScore}
                          </span>
                        </div>
                      </td>
                      <td className="py-2">
                        {o.nasaJplUrl && (
                          <a
                            href={o.nasaJplUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center text-cyan-400 hover:text-cyan-300"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
