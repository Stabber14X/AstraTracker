'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ExternalLink,
  Filter,
  Flame,
  Orbit,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { AnalyzedNeoObject, NeoFeedReport } from '@/types/astratracker';

interface NasaNeoPanelProps {
  report: NeoFeedReport | null;
  loading: boolean;
  onRefresh: () => void;
}

type SortKey = 'distance' | 'hazard' | 'energy' | 'diameter';

export function NasaNeoPanel({
  report,
  loading,
  onRefresh,
}: NasaNeoPanelProps) {
  const [phaOnly, setPhaOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('distance');
  const [hoveredPoint, setHoveredPoint] = useState<{
    obj: AnalyzedNeoObject;
    x: number;
    y: number;
  } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const scatter = useMemo(() => {
    const objs = report?.objects ?? [];
    if (objs.length === 0) return { points: [], maxLd: 50, maxDiam: 500 };
    const maxLd = Math.max(20, ...objs.map((o) => o.missDistanceLunar));
    const maxDiam = Math.max(100, ...objs.map((o) => o.estimatedDiameterMaxM));
    const logMax = Math.log10(maxDiam + 10);
    return {
      maxLd,
      maxDiam,
      logMax,
      points: objs.slice(0, 50).map((o) => {
        const x = 68 + (o.missDistanceLunar / maxLd) * 690;
        const y =
          225 -
          (Math.log10(Math.max(1, o.estimatedDiameterMeanM)) / logMax) * 190;
        const r = Math.min(
          14,
          Math.max(
            4.2,
            Math.log10(Math.max(0.01, o.kineticEnergyMegatonsTnt) * 100 + 1) *
              3.2,
          ),
        );
        return { obj: o, x, y, r };
      }),
    };
  }, [report]);

  const displayedObjects = useMemo(() => {
    const list = (report?.objects ?? []).filter((o) =>
      phaOnly ? o.isPotentiallyHazardous : true,
    );
    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'hazard') return b.hazardIndexScore - a.hazardIndexScore;
      if (sortBy === 'energy')
        return b.kineticEnergyMegatonsTnt - a.kineticEnergyMegatonsTnt;
      if (sortBy === 'diameter')
        return b.estimatedDiameterMeanM - a.estimatedDiameterMeanM;
      return a.missDistanceLunar - b.missDistanceLunar;
    });
    return sorted;
  }, [report, phaOnly, sortBy]);

  const yTicks = [10, 50, 200, 1000];
  const oneLdX =
    scatter.maxLd > 0 ? 68 + (1 / scatter.maxLd) * 690 : 68;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="hud-panel flex flex-col justify-between gap-3 rounded-xl p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-500/10 text-amber-300">
            <Orbit className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-white">
              NASA NeoWs — Near-Earth Asteroid Flybys & Impact Energy
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Live feed from{' '}
              <code className="font-mono-tabular text-sky-300">
                api.nasa.gov/neo/rest/v1/feed
              </code>{' '}
              enriched with stony-body mass (ρ = 2600 kg/m³), kinetic yield (MT TNT), and composite Hazard Attention Index.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {report && (
            <span
              className={`rounded-full px-2.5 py-1 font-mono-tabular text-[10px] font-semibold ${
                report.liveApiUsed
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/35'
                  : 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/35'
              }`}
            >
              {report.liveApiUsed ? 'LIVE NASA API' : 'CACHED MODEL'}
            </span>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Querying NASA...' : 'Refresh NeoWs'}
          </button>
        </div>
      </div>

      {!report && loading && (
        <div className="hud-panel flex items-center justify-center gap-2 rounded-xl py-16 text-xs text-slate-400">
          <RefreshCw className="h-4 w-4 animate-spin text-sky-400" />
          Retrieving Near-Earth Object orbital elements from NASA NeoWs...
        </div>
      )}

      {report && (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="hud-panel rounded-xl border-t-2 border-t-sky-400/60 p-4">
              <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-slate-400">
                Tracked Flybys ({report.startDate} → {report.endDate})
              </div>
              <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-white">
                {report.totalCount}
              </div>
            </div>
            <div className="hud-panel rounded-xl border-t-2 border-t-rose-500/70 p-4">
              <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-slate-400">
                Potentially Hazardous (PHA)
              </div>
              <div className="mt-1.5 font-mono-tabular text-2xl font-bold text-rose-400">
                {report.potentiallyHazardousCount}
              </div>
            </div>
            <div className="hud-panel rounded-xl border-t-2 border-t-cyan-400/60 p-4">
              <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-slate-400">
                Closest Flyby Approach
              </div>
              <div className="mt-1.5 font-mono-tabular text-xl font-bold text-sky-300">
                {report.closestApproach
                  ? `${report.closestApproach.missDistanceLunar} LD`
                  : 'N/A'}
              </div>
              {report.closestApproach && (
                <div className="mt-0.5 truncate font-mono-tabular text-[10px] text-slate-400">
                  {report.closestApproach.name} ·{' '}
                  {(report.closestApproach.missDistanceKm / 1e6).toFixed(2)}M km
                </div>
              )}
            </div>
            <div className="hud-panel rounded-xl border-t-2 border-t-amber-400/70 p-4">
              <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-slate-400">
                Peak Kinetic Yield
              </div>
              <div className="mt-1.5 font-mono-tabular text-xl font-bold text-amber-300">
                {report.highestEnergyObject
                  ? `${report.highestEnergyObject.kineticEnergyMegatonsTnt.toLocaleString()} MT`
                  : 'N/A'}
              </div>
              {report.highestEnergyObject && (
                <div className="mt-0.5 truncate font-mono-tabular text-[10px] text-slate-400">
                  {report.highestEnergyObject.name} (~
                  {report.highestEnergyObject.estimatedDiameterMeanM}m)
                </div>
              )}
            </div>
          </div>

          {/* Interactive SVG Hazard Matrix Scatter Plot */}
          <div className="hud-panel relative rounded-xl p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-wider text-slate-200">
                <Sparkles className="h-4 w-4 text-sky-400" />
                Miss Distance (Lunar Distances) vs. Mean Diameter (Log) — Radius = Kinetic Yield
              </h3>
              <div className="flex items-center gap-4 text-[11px]">
                <span className="flex items-center gap-1.5 text-rose-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                  Potentially Hazardous (PHA)
                </span>
                <span className="flex items-center gap-1.5 text-sky-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
                  Non-PHA Flyby
                </span>
              </div>
            </div>

            <div className="relative">
              <svg viewBox="0 0 790 265" className="h-auto w-full select-none">
                <defs>
                  <linearGradient id="neoDangerZone" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="rgba(244, 63, 94, 0.14)" />
                    <stop offset="100%" stopColor="rgba(244, 63, 94, 0)" />
                  </linearGradient>
                </defs>

                {/* Plot Frame */}
                <rect
                  x={62}
                  y={16}
                  width={708}
                  height={216}
                  rx={6}
                  fill="#060912"
                  stroke="rgba(148,163,184,0.14)"
                />

                {/* Close-Approach Watch Zone */}
                <rect
                  x={62}
                  y={16}
                  width={155}
                  height={216}
                  rx={6}
                  fill="url(#neoDangerZone)"
                />

                {/* 1 Lunar Distance Reference Line */}
                <line
                  x1={oneLdX}
                  y1={16}
                  x2={oneLdX}
                  y2={232}
                  stroke="rgba(245, 158, 11, 0.55)"
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
                <text
                  x={oneLdX + 4}
                  y={28}
                  fill="#fbbf24"
                  fontSize={8.5}
                  fontWeight={600}
                  className="font-mono-tabular"
                >
                  1 LD (MOON)
                </text>

                {/* Horizontal Logarithmic Diameter Grid Lines */}
                {yTicks.map((d) => {
                  if (!scatter.logMax) return null;
                  const y = 225 - (Math.log10(d) / scatter.logMax) * 190;
                  if (y < 20 || y > 228) return null;
                  return (
                    <g key={d}>
                      <line
                        x1={62}
                        y1={y}
                        x2={770}
                        y2={y}
                        stroke="rgba(148,163,184,0.09)"
                        strokeDasharray="2 4"
                      />
                      <text
                        x={55}
                        y={y + 3}
                        textAnchor="end"
                        fill="#64748b"
                        fontSize={9}
                        className="font-mono-tabular"
                      >
                        {d >= 1000 ? '1 km' : `${d} m`}
                      </text>
                    </g>
                  );
                })}

                {/* Vertical Lunar Distance Grid Lines */}
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const x = 68 + frac * 690;
                  const ldVal = (frac * scatter.maxLd).toFixed(0);
                  return (
                    <g key={frac}>
                      <line
                        x1={x}
                        y1={16}
                        x2={x}
                        y2={232}
                        stroke="rgba(148,163,184,0.08)"
                        strokeDasharray="2 4"
                      />
                      <text
                        x={x}
                        y={248}
                        textAnchor="middle"
                        fill="#94a3b8"
                        fontSize={9.5}
                        className="font-mono-tabular"
                      >
                        {ldVal} LD
                      </text>
                    </g>
                  );
                })}

                {/* Hover Crosshair */}
                {hoveredPoint && (
                  <g pointerEvents="none">
                    <line
                      x1={hoveredPoint.x}
                      y1={16}
                      x2={hoveredPoint.x}
                      y2={232}
                      stroke="rgba(56, 189, 248, 0.35)"
                      strokeDasharray="3 3"
                    />
                    <line
                      x1={62}
                      y1={hoveredPoint.y}
                      x2={770}
                      y2={hoveredPoint.y}
                      stroke="rgba(56, 189, 248, 0.35)"
                      strokeDasharray="3 3"
                    />
                  </g>
                )}

                {/* Asteroid Bubbles */}
                {scatter.points.map(({ obj, x, y, r }) => {
                  const isActive =
                    hoveredPoint?.obj.id === obj.id || selectedId === obj.id;
                  return (
                    <g
                      key={obj.id}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredPoint({ obj, x, y })}
                      onMouseLeave={() => setHoveredPoint(null)}
                      onClick={() =>
                        setSelectedId((prev) => (prev === obj.id ? null : obj.id))
                      }
                    >
                      {isActive && (
                        <circle
                          cx={x}
                          cy={y}
                          r={r + 5}
                          fill="none"
                          stroke={obj.isPotentiallyHazardous ? '#fda4af' : '#7dd3fc'}
                          strokeWidth={1.2}
                        />
                      )}
                      <circle
                        cx={x}
                        cy={y}
                        r={r}
                        fill={
                          obj.isPotentiallyHazardous
                            ? 'rgba(244, 63, 94, 0.62)'
                            : 'rgba(56, 189, 248, 0.48)'
                        }
                        stroke={obj.isPotentiallyHazardous ? '#fda4af' : '#7dd3fc'}
                        strokeWidth={isActive ? 1.8 : 1}
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Floating Dark HUD Tooltip */}
              {hoveredPoint && (
                <div
                  className="pointer-events-none absolute z-20 w-56 rounded-lg hud-panel-elevated p-2.5 text-[11px]"
                  style={{
                    left: `${Math.min(72, Math.max(4, (hoveredPoint.x / 790) * 100 + 2))}%`,
                    top: `${Math.min(58, Math.max(4, (hoveredPoint.y / 265) * 100 - 4))}%`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold text-white">
                      {hoveredPoint.obj.name}
                    </span>
                    {hoveredPoint.obj.isPotentiallyHazardous && (
                      <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono-tabular text-[9px] font-semibold text-rose-300">
                        PHA
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5 font-mono-tabular text-[10px]">
                    <div className="rounded bg-white/[0.04] px-1.5 py-1">
                      <div className="text-[9px] text-slate-500">MISS DIST</div>
                      <div className="text-sky-300">
                        {hoveredPoint.obj.missDistanceLunar} LD
                      </div>
                    </div>
                    <div className="rounded bg-white/[0.04] px-1.5 py-1">
                      <div className="text-[9px] text-slate-500">DIAMETER</div>
                      <div className="text-slate-200">
                        {hoveredPoint.obj.estimatedDiameterMeanM} m
                      </div>
                    </div>
                    <div className="rounded bg-white/[0.04] px-1.5 py-1">
                      <div className="text-[9px] text-slate-500">YIELD</div>
                      <div className="text-amber-300">
                        {hoveredPoint.obj.kineticEnergyMegatonsTnt.toFixed(2)} MT
                      </div>
                    </div>
                    <div className="rounded bg-white/[0.04] px-1.5 py-1">
                      <div className="text-[9px] text-slate-500">VELOCITY</div>
                      <div className="text-emerald-300">
                        {hoveredPoint.obj.relativeVelocityKmS} km/s
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* NEO Data Table with Filter & Sort Controls */}
          <div className="hud-panel overflow-hidden rounded-xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-3">
              <h3 className="flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-wider text-slate-200">
                <Flame className="h-4 w-4 text-amber-400" />
                Approaching Near-Earth Objects ({displayedObjects.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setPhaOnly((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    phaOnly
                      ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                      : 'border-white/[0.09] bg-[#070b13] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Filter className="h-3 w-3" />
                  PHA Only
                </button>
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] bg-[#070b13] px-2 py-1 text-[11px] text-slate-400">
                  <ArrowUpDown className="h-3 w-3 text-sky-400" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortKey)}
                    className="bg-transparent text-slate-200 focus:outline-none"
                  >
                    <option value="distance" className="bg-[#0b1326]">
                      Sort: Closest Flyby
                    </option>
                    <option value="hazard" className="bg-[#0b1326]">
                      Sort: Hazard Score
                    </option>
                    <option value="energy" className="bg-[#0b1326]">
                      Sort: Kinetic Energy
                    </option>
                    <option value="diameter" className="bg-[#0b1326]">
                      Sort: Mean Diameter
                    </option>
                  </select>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-[#070b13] text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-2.5">Designation</th>
                    <th className="px-3 py-2.5">Approach UTC</th>
                    <th className="px-3 py-2.5">Miss Dist (LD / km)</th>
                    <th className="px-3 py-2.5">Rel Vel</th>
                    <th className="px-3 py-2.5">Mean Diam</th>
                    <th className="px-3 py-2.5">Kinetic Yield</th>
                    <th className="px-3 py-2.5">Hazard Index</th>
                    <th className="px-4 py-2.5 text-right">JPL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] font-mono-tabular text-[11px]">
                  {displayedObjects.slice(0, 35).map((o) => {
                    const highlighted = selectedId === o.id;
                    return (
                      <tr
                        key={o.id}
                        onClick={() =>
                          setSelectedId((prev) => (prev === o.id ? null : o.id))
                        }
                        className={`cursor-pointer transition ${
                          highlighted
                            ? 'bg-sky-500/15'
                            : 'hover:bg-white/[0.03] odd:bg-white/[0.01]'
                        }`}
                      >
                        <td className="px-4 py-2.5 font-semibold text-slate-100">
                          {o.name}
                          {o.isPotentiallyHazardous && (
                            <span className="ml-2 rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] text-rose-300 ring-1 ring-rose-500/40">
                              PHA
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-slate-400">
                          {o.closeApproachDateFull}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-semibold text-sky-300">
                            {o.missDistanceLunar} LD
                          </span>{' '}
                          <span className="text-[10px] text-slate-500">
                            ({(o.missDistanceKm / 1e6).toFixed(2)}M km)
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-slate-200">
                          {o.relativeVelocityKmS} km/s
                        </td>
                        <td className="px-3 py-2.5 text-slate-300">
                          {o.estimatedDiameterMeanM} m
                        </td>
                        <td className="px-3 py-2.5 text-amber-300">
                          {o.kineticEnergyMegatonsTnt < 0.01
                            ? `${(o.kineticEnergyMegatonsTnt * 1000).toFixed(1)} kT`
                            : `${o.kineticEnergyMegatonsTnt.toFixed(2)} MT`}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-white/[0.07]">
                              <div
                                className={`h-full rounded-full ${
                                  o.hazardIndexScore >= 60
                                    ? 'bg-rose-500'
                                    : o.hazardIndexScore >= 35
                                      ? 'bg-amber-400'
                                      : 'bg-sky-400'
                                }`}
                                style={{ width: `${o.hazardIndexScore}%` }}
                              />
                            </div>
                            <span className="text-[11px] text-slate-300">
                              {o.hazardIndexScore}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {o.nasaJplUrl && (
                            <a
                              href={o.nasaJplUrl}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center rounded border border-white/[0.08] bg-white/[0.04] p-1 text-sky-400 transition hover:border-sky-400/40 hover:text-sky-200"
                              title="Open NASA JPL Small-Body Database"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
