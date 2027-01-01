'use client';

import React from 'react';
import { Activity, Flame, RefreshCw, Sun, Wind } from 'lucide-react';
import type { SpaceWeatherReport } from '@/types/astratracker';

interface SpaceWeatherPanelProps {
  report: SpaceWeatherReport | null;
  loading: boolean;
  onRefresh: () => void;
}

const KP_LEVELS = [
  { kp: 1, label: 'G0', color: 'bg-emerald-500' },
  { kp: 2, label: 'G0', color: 'bg-emerald-500' },
  { kp: 3, label: 'G0', color: 'bg-emerald-400' },
  { kp: 4, label: 'G0', color: 'bg-lime-400' },
  { kp: 5, label: 'G1', color: 'bg-amber-400' },
  { kp: 6, label: 'G2', color: 'bg-orange-400' },
  { kp: 7, label: 'G3', color: 'bg-orange-500' },
  { kp: 8, label: 'G4', color: 'bg-rose-500' },
  { kp: 9, label: 'G5', color: 'bg-fuchsia-500' },
];

export function SpaceWeatherPanel({
  report,
  loading,
  onRefresh,
}: SpaceWeatherPanelProps) {
  const dragAccent =
    report?.leoAtmosphericDragAdvisory === 'SEVERE'
      ? 'border-rose-500/45 bg-rose-500/[0.08] text-rose-200'
      : report?.leoAtmosphericDragAdvisory === 'ELEVATED'
        ? 'border-amber-500/45 bg-amber-500/[0.08] text-amber-200'
        : 'border-emerald-500/35 bg-emerald-500/[0.07] text-emerald-200';

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="hud-panel flex flex-col justify-between gap-3 rounded-xl p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-500/10 text-amber-300">
            <Sun className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-white">
              NASA DONKI Space Weather & LEO Thermospheric Drag Monitor
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Monitors Solar Flares (FLR), Coronal Mass Ejections (CME), and Planetary Kp Geomagnetic Storms (GST) to assess thermospheric expansion and LEO orbital decay.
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
              {report.liveApiUsed ? 'LIVE NASA DONKI' : 'FALLBACK MODEL'}
            </span>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Querying DONKI...' : 'Refresh Space Weather'}
          </button>
        </div>
      </div>

      {!report && loading && (
        <div className="hud-panel flex items-center justify-center gap-2 rounded-xl py-16 text-xs text-slate-400">
          <RefreshCw className="h-4 w-4 animate-spin text-amber-400" />
          Querying NASA DONKI solar & geomagnetic telemetry feeds...
        </div>
      )}

      {report && (
        <>
          {/* Top Telemetry Strip: Planetary Kp-Index Gauge + LEO Drag Advisory */}
          <div className="grid gap-4 lg:grid-cols-[1.1fr_1.4fr]">
            {/* NOAA Planetary Kp 9-Bar Telemetry Meter */}
            <div className="hud-panel rounded-xl p-4">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <div className="font-mono-tabular text-[10px] uppercase tracking-widest text-slate-400">
                    Planetary Geomagnetic Index (Kp)
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-2 font-mono-tabular">
                    <span className="text-2xl font-bold text-white">
                      Kp {report.maxKpIndex.toFixed(1)}
                    </span>
                    <span className="rounded bg-white/[0.08] px-2 py-0.5 text-xs font-semibold text-amber-300">
                      NOAA {report.noaaGeomagneticScale}
                    </span>
                  </div>
                </div>
                <div className="text-right font-mono-tabular text-[10px] text-slate-400">
                  <div>LOOKBACK</div>
                  <div className="text-slate-200">{report.lookbackDays} DAYS</div>
                </div>
              </div>

              <div className="grid grid-cols-9 gap-1.5">
                {KP_LEVELS.map((bar) => {
                  const active = report.maxKpIndex >= bar.kp - 0.3;
                  return (
                    <div key={bar.kp} className="flex flex-col items-center gap-1">
                      <div className="flex h-12 w-full items-end rounded bg-white/[0.04] p-0.5">
                        <div
                          className={`w-full rounded-sm transition-all ${
                            active ? bar.color : 'bg-white/[0.07]'
                          }`}
                          style={{ height: `${25 + bar.kp * 8}%` }}
                        />
                      </div>
                      <span
                        className={`font-mono-tabular text-[9px] ${
                          active ? 'font-bold text-slate-200' : 'text-slate-500'
                        }`}
                      >
                        {bar.kp}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex items-center justify-between font-mono-tabular text-[9px] text-slate-500">
                <span>QUIET (G0)</span>
                <span>STORM THRESHOLD (Kp 5 / G1)</span>
                <span>EXTREME (G5)</span>
              </div>
            </div>

            {/* LEO Thermospheric Drag Advisory Card */}
            <div
              className={`flex flex-col justify-between rounded-xl border p-4 ${dragAccent}`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-display text-sm font-bold">
                    <Activity className="h-4 w-4" />
                    LEO Atmospheric Drag Advisory:{' '}
                    {report.leoAtmosphericDragAdvisory}
                  </div>
                  <span className="rounded-full border border-current/30 px-2.5 py-0.5 font-mono-tabular text-[10px] font-bold">
                    SCALE {report.noaaGeomagneticScale}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed opacity-90">
                  {report.dragAdvisorySummary}
                </p>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-current/15 pt-3 font-mono-tabular text-[11px]">
                <div>
                  <div className="text-[9px] opacity-70">SOLAR FLARES</div>
                  <div className="text-sm font-bold">{report.solarFlares.length}</div>
                </div>
                <div>
                  <div className="text-[9px] opacity-70">GEO STORMS</div>
                  <div className="text-sm font-bold">
                    {report.geomagneticStorms.length}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] opacity-70">CME EVENTS</div>
                  <div className="text-sm font-bold">{report.cmes.length}</div>
                </div>
              </div>
            </div>
          </div>

          {/* 3-Column Event Telemetry Streams */}
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Solar Flares */}
            <div className="hud-panel rounded-xl p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-wider text-amber-300">
                  <Flame className="h-4 w-4" />
                  Solar Flares ({report.solarFlares.length})
                </h3>
                <span className="font-mono-tabular text-[9px] text-slate-500">
                  GOES X-RAY
                </span>
              </div>
              <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
                {report.solarFlares.map((f) => {
                  const isX = f.classType.startsWith('X');
                  const isM = f.classType.startsWith('M');
                  const severityWidth = isX ? '95%' : isM ? '62%' : '30%';
                  return (
                    <div
                      key={f.flrId}
                      className="hud-inset rounded-lg p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`rounded px-2 py-0.5 font-mono-tabular text-[11px] font-bold ${
                            isX
                              ? 'bg-rose-500/25 text-rose-300 ring-1 ring-rose-500/40'
                              : isM
                                ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/35'
                                : 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30'
                          }`}
                        >
                          Class {f.classType}
                        </span>
                        <span className="font-mono-tabular text-[10px] text-slate-400">
                          {f.sourceLocation || 'Heliographic N/A'}
                        </span>
                      </div>
                      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className={`h-full rounded-full ${
                            isX
                              ? 'bg-rose-500'
                              : isM
                                ? 'bg-amber-400'
                                : 'bg-sky-400'
                          }`}
                          style={{ width: severityWidth }}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between font-mono-tabular text-[10px] text-slate-400">
                        <span>Peak {f.peakTime.slice(0, 19).replace('T', ' ')}Z</span>
                        {f.activeRegionNum && (
                          <span className="text-slate-300">AR {f.activeRegionNum}</span>
                        )}
                      </div>
                      {f.note && (
                        <p className="mt-1.5 line-clamp-2 text-[11px] text-slate-400">
                          {f.note}
                        </p>
                      )}
                    </div>
                  );
                })}
                {report.solarFlares.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-500">
                    No significant flares logged in lookback window.
                  </p>
                )}
              </div>
            </div>

            {/* Geomagnetic Storms */}
            <div className="hud-panel rounded-xl p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-wider text-rose-300">
                  <Activity className="h-4 w-4" />
                  Geomagnetic Storms ({report.geomagneticStorms.length})
                </h3>
                <span className="font-mono-tabular text-[9px] text-slate-500">
                  3-HR KP
                </span>
              </div>
              <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
                {report.geomagneticStorms.map((g) => (
                  <div
                    key={g.gstId}
                    className="hud-inset rounded-lg p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-mono-tabular">
                      <span className="rounded bg-rose-500/20 px-2 py-0.5 font-bold text-rose-300 ring-1 ring-rose-500/35">
                        {g.noaaScale} · Kp {g.maxKpIndex.toFixed(1)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {g.startTime.slice(0, 16).replace('T', ' ')}Z
                      </span>
                    </div>
                    {/* Inline Mini Kp Sparkline Bars */}
                    <div className="mt-2.5 flex h-10 items-end gap-1 rounded bg-white/[0.03] px-2 py-1">
                      {g.kpReadings.slice(0, 10).map((k, idx) => {
                        const pct = Math.min(100, (k.kpIndex / 9) * 100);
                        return (
                          <div
                            key={idx}
                            title={`Kp ${k.kpIndex} @ ${k.observedTime}`}
                            className={`flex-1 rounded-t-sm ${
                              k.kpIndex >= 7
                                ? 'bg-rose-500'
                                : k.kpIndex >= 5
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-400'
                            }`}
                            style={{ height: `${Math.max(18, pct)}%` }}
                          />
                        );
                      })}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {g.kpReadings.slice(0, 6).map((k, idx) => (
                        <span
                          key={idx}
                          className="rounded bg-white/[0.05] px-1.5 py-0.5 font-mono-tabular text-[9px] text-slate-300"
                        >
                          Kp {k.kpIndex}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
                {report.geomagneticStorms.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Geomagnetic field quiet (Kp &lt; 5) during lookback period.
                  </p>
                )}
              </div>
            </div>

            {/* Coronal Mass Ejections */}
            <div className="hud-panel rounded-xl p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
                  <Wind className="h-4 w-4" />
                  Coronal Mass Ejections ({report.cmes.length})
                </h3>
                <span className="font-mono-tabular text-[9px] text-slate-500">
                  SOHO / STEREO
                </span>
              </div>
              <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
                {report.cmes.map((c) => {
                  const fast = (c.speedKmS ?? 0) >= 800;
                  const extreme = (c.speedKmS ?? 0) >= 1500;
                  return (
                    <div
                      key={c.activityId}
                      className="hud-inset rounded-lg p-3 text-xs"
                    >
                      <div className="flex items-center justify-between font-mono-tabular">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                              extreme
                                ? 'bg-rose-500/20 text-rose-300'
                                : fast
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-sky-500/15 text-sky-300'
                            }`}
                          >
                            {c.speedKmS ? `${c.speedKmS} km/s` : 'Speed TBD'}
                          </span>
                          {c.halfAngleDeg !== null && (
                            <span className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[9px] text-slate-300">
                              ±{c.halfAngleDeg}°
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {c.startTime.slice(0, 16).replace('T', ' ')}Z
                        </span>
                      </div>
                      {c.note && (
                        <p className="mt-1.5 line-clamp-3 text-[11px] leading-relaxed text-slate-400">
                          {c.note}
                        </p>
                      )}
                    </div>
                  );
                })}
                {report.cmes.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-500">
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
