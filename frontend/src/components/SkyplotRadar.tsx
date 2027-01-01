'use client';

import React from 'react';
import type { TopocentricLookAngles } from '@/types/astratracker';

interface SkyplotRadarProps {
  satelliteName: string;
  observerName: string;
  lookAngles?: TopocentricLookAngles;
}

/**
 * Polar Topocentric Azimuth/Elevation Skyplot Radar (0° Zenith at center, 0° Horizon at rim)
 * with real-time RF Doppler shift telemetry across VHF, UHF, and S-Band frequencies.
 */
export function SkyplotRadar({
  satelliteName,
  observerName,
  lookAngles,
}: SkyplotRadarProps) {
  const size = 200;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 78;

  let satX = cx;
  let satY = cy;
  const visible = Boolean(lookAngles && lookAngles.elevationDeg > 0);

  if (lookAngles) {
    const r = ((90 - Math.max(0, lookAngles.elevationDeg)) / 90) * maxR;
    const azRad = ((lookAngles.azimuthDeg - 90) * Math.PI) / 180;
    satX = cx + r * Math.cos(azRad);
    satY = cy + r * Math.sin(azRad);
  }

  return (
    <div className="rounded-xl border border-cyan-500/15 bg-[#0b1326] p-4">
      <div className="mb-2 flex items-center justify-between">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
            Topocentric Skyplot & RF Doppler
          </h4>
          <p className="text-[11px] text-slate-400">
            Observer: {observerName}
          </p>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            visible
              ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
              : 'bg-slate-700/60 text-slate-400'
          }`}
        >
          {visible ? 'ABOVE HORIZON' : 'BELOW HORIZON'}
        </span>
      </div>

      <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
        <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto h-44 w-44">
          <circle
            cx={cx}
            cy={cy}
            r={maxR}
            fill="#060c1a"
            stroke="rgba(56,189,248,0.35)"
            strokeWidth={1.2}
          />
          {[30, 60].map((el) => (
            <circle
              key={el}
              cx={cx}
              cy={cy}
              r={((90 - el) / 90) * maxR}
              fill="none"
              stroke="rgba(148,163,184,0.18)"
              strokeDasharray="3 3"
            />
          ))}
          <line
            x1={cx - maxR}
            y1={cy}
            x2={cx + maxR}
            y2={cy}
            stroke="rgba(148,163,184,0.18)"
          />
          <line
            x1={cx}
            y1={cy - maxR}
            x2={cx}
            y2={cy + maxR}
            stroke="rgba(148,163,184,0.18)"
          />

          <text x={cx - 4} y={13} fill="#94a3b8" fontSize={10} fontWeight={600}>
            N
          </text>
          <text
            x={cx - 3}
            y={size - 5}
            fill="#94a3b8"
            fontSize={10}
            fontWeight={600}
          >
            S
          </text>
          <text
            x={size - 13}
            y={cy + 3}
            fill="#94a3b8"
            fontSize={10}
            fontWeight={600}
          >
            E
          </text>
          <text x={5} y={cy + 3} fill="#94a3b8" fontSize={10} fontWeight={600}>
            W
          </text>

          {lookAngles && (
            <g>
              <line
                x1={cx}
                y1={cy}
                x2={satX}
                y2={satY}
                stroke={visible ? 'rgba(52,211,153,0.5)' : 'rgba(244,63,94,0.35)'}
                strokeDasharray="2 2"
              />
              <circle
                cx={satX}
                cy={satY}
                r={5.5}
                fill={visible ? '#34d399' : '#f43f5e'}
                stroke="#ffffff"
                strokeWidth={1.3}
              />
            </g>
          )}
        </svg>

        {lookAngles ? (
          <div className="space-y-2 text-xs font-mono-tabular">
            <div className="flex justify-between border-b border-slate-800 pb-1">
              <span className="text-slate-400">Target</span>
              <span className="truncate font-semibold text-slate-100">
                {satelliteName}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Azimuth / Elev</span>
              <span className="text-cyan-300">
                {lookAngles.azimuthDeg.toFixed(1)}° /{' '}
                {lookAngles.elevationDeg.toFixed(1)}°
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Slant Range</span>
              <span className="text-slate-100">
                {lookAngles.slantRangeKm.toLocaleString()} km
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Range Rate</span>
              <span
                className={
                  lookAngles.rangeRateKmS < 0
                    ? 'text-emerald-300'
                    : 'text-amber-300'
                }
              >
                {lookAngles.rangeRateKmS >= 0 ? '+' : ''}
                {lookAngles.rangeRateKmS.toFixed(3)} km/s
              </span>
            </div>
            <div className="mt-2 rounded-lg bg-[#070d1c] p-2 text-[11px]">
              <div className="mb-1 text-[10px] uppercase tracking-wider text-slate-400">
                RF Doppler Shift (Δf)
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">VHF 145.8 MHz</span>
                <span className="text-sky-300">
                  {lookAngles.dopplerVhf145MhzHz >= 0 ? '+' : ''}
                  {(lookAngles.dopplerVhf145MhzHz / 1000).toFixed(2)} kHz
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">UHF 437.8 MHz</span>
                <span className="text-cyan-300">
                  {lookAngles.dopplerUhf437MhzHz >= 0 ? '+' : ''}
                  {(lookAngles.dopplerUhf437MhzHz / 1000).toFixed(2)} kHz
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">S-Band 2.2 GHz</span>
                <span className="text-violet-300">
                  {lookAngles.dopplerSBand2200MhzHz >= 0 ? '+' : ''}
                  {(lookAngles.dopplerSBand2200MhzHz / 1000).toFixed(2)} kHz
                </span>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            Select a satellite to compute live topocentric radar look-angles.
          </p>
        )}
      </div>
    </div>
  );
}
