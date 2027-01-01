'use client';

import React from 'react';
import { Activity, Flame, Sun, Wind } from 'lucide-react';
import type { SpaceWeatherReport } from '@/types/astratracker';

interface SpaceWeatherPanelProps {
  report: SpaceWeatherReport | null;
  loading: boolean;
  onRefresh: () => void;
}

export function SpaceWeatherPanel({
  report,
  loading,
  onRefresh,
}: SpaceWeatherPanelProps) {
  const dragBadge =
    report?.leoAtmosphericDragAdvisory === 'SEVERE'
      ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
      : report?.leoAtmosphericDragAdvisory === 'ELEVATED'
        ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
        : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200';

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-cyan-500/20 bg-[#0b1326] p-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-amber-300">
            <Sun className="h-5 w-5" />
            <h2 className="text-base font-semibold">
              NASA DONKI Space Weather & LEO Thermospheric Drag Monitor
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Tracks Solar Flares (FLR), Coronal Mass Ejections (CME), and Planetary Kp Geomagnetic Storms (GST) to quantify thermospheric expansion and orbital decay risk for LEO satellites.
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
              {report.liveApiUsed ? 'LIVE NASA DONKI' : 'FALLBACK MODEL'}
            </span>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="rounded-lg border border-amber-400/30 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
          >
            {loading ? 'Querying DONKI...' : 'Refresh Space Weather'}
          </button>
        </div>
      </div>

      {report && (
        <>
          {/* Orbital Drag Scientific Advisory Banner */}
          <div className={`rounded-xl border p-4 ${dragBadge}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Activity className="h-4 w-4" />
                LEO Atmospheric Drag Advisory: {report.leoAtmosphericDragAdvisory}
              </div>
              <div className="font-mono-tabular text-xs font-bold">
                Peak Kp = {report.maxKpIndex.toFixed(2)} • NOAA Scale{' '}
                {report.noaaGeomagneticScale}
              </div>
            </div>
            <p className="mt-1.5 text-xs opacity-90">
              {report.dragAdvisorySummary}
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {/* Solar Flares */}
            <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
              <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                <Flame className="h-4 w-4" />
                Solar Flares ({report.solarFlares.length})
              </h3>
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {report.solarFlares.map((f) => (
                  <div
                    key={f.flrId}
                    className="rounded-lg border border-slate-800/80 bg-[#070d1c] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`rounded px-2 py-0.5 font-mono-tabular text-[11px] font-bold ${
                          f.classType.startsWith('X')
                            ? 'bg-rose-500/25 text-rose-300'
                            : f.classType.startsWith('M')
                              ? 'bg-amber-500/25 text-amber-300'
                              : 'bg-cyan-500/20 text-cyan-300'
                        }`}
                      >
                        Class {f.classType}
                      </span>
                      <span className="font-mono-tabular text-[10px] text-slate-400">
                        {f.sourceLocation}
                      </span>
                    </div>
                    <div className="mt-1.5 font-mono-tabular text-[10px] text-slate-400">
                      Peak: {f.peakTime.slice(0, 19).replace('T', ' ')}Z
                    </div>
                    {f.note && (
                      <p className="mt-1 line-clamp-2 text-[11px] text-slate-300">
                        {f.note}
                      </p>
                    )}
                  </div>
                ))}
                {report.solarFlares.length === 0 && (
                  <p className="text-xs text-slate-500">
                    No significant flares logged in lookback window.
                  </p>
                )}
              </div>
            </div>

            {/* Geomagnetic Storms */}
            <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
              <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-300">
                <Activity className="h-4 w-4" />
                Geomagnetic Storms ({report.geomagneticStorms.length})
              </h3>
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {report.geomagneticStorms.map((g) => (
                  <div
                    key={g.gstId}
                    className="rounded-lg border border-slate-800/80 bg-[#070d1c] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-mono-tabular">
                      <span className="font-bold text-rose-300">
                        {g.noaaScale} • Kp {g.maxKpIndex.toFixed(2)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {g.startTime.slice(0, 16).replace('T', ' ')}Z
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {g.kpReadings.slice(0, 6).map((k, idx) => (
                        <span
                          key={idx}
                          className="rounded bg-slate-800 px-1.5 py-0.5 font-mono-tabular text-[10px] text-slate-300"
                        >
                          Kp {k.kpIndex}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
                {report.geomagneticStorms.length === 0 && (
                  <p className="text-xs text-slate-500">
                    Geomagnetic field quiet (Kp &lt; 5) during lookback period.
                  </p>
                )}
              </div>
            </div>

            {/* Coronal Mass Ejections */}
            <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
              <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
                <Wind className="h-4 w-4" />
                Coronal Mass Ejections ({report.cmes.length})
              </h3>
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {report.cmes.map((c) => (
                  <div
                    key={c.activityId}
                    className="rounded-lg border border-slate-800/80 bg-[#070d1c] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-mono-tabular">
                      <span className="font-semibold text-cyan-300">
                        {c.speedKmS ? `${c.speedKmS} km/s` : 'Speed TBD'}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {c.startTime.slice(0, 16).replace('T', ' ')}Z
                      </span>
                    </div>
                    {c.halfAngleDeg !== null && (
                      <div className="mt-0.5 font-mono-tabular text-[10px] text-slate-400">
                        Half-angle: {c.halfAngleDeg}°
                      </div>
                    )}
                    {c.note && (
                      <p className="mt-1 line-clamp-3 text-[11px] text-slate-300">
                        {c.note}
                      </p>
                    )}
                  </div>
                ))}
                {report.cmes.length === 0 && (
                  <p className="text-xs text-slate-500">
                    No CME events logged in lookback window.
                  </p>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
