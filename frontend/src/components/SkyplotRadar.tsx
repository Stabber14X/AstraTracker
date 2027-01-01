'use client';

import React from 'react';
import { Radio } from 'lucide-react';
import type { TopocentricLookAngles } from '@/types/astratracker';

interface SkyplotRadarProps {
  satelliteName: string;
  observerName: string;
  lookAngles?: TopocentricLookAngles;
}

/**
 * Polar Topocentric Azimuth/Elevation Skyplot Radar (90° Zenith at center, 0° Horizon at rim)
 * with live RF Doppler shift telemetry and bidirectional frequency-shift meters across VHF, UHF, and S-Band.
 */
export function SkyplotRadar({
  satelliteName,
  observerName,
  lookAngles,
}: SkyplotRadarProps) {
  const size = 220;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 84;

  let satX = cx;
  let satY = cy;
  const visible = Boolean(lookAngles && lookAngles.elevationDeg > 0);

  if (lookAngles) {
    const r = ((90 - Math.max(0, lookAngles.elevationDeg)) / 90) * maxR;
    const azRad = ((lookAngles.azimuthDeg - 90) * Math.PI) / 180;
    satX = cx + r * Math.cos(azRad);
    satY = cy + r * Math.sin(azRad);
  }

  const dopplerBands = lookAngles
    ? [
        {
          label: 'VHF 145.8 MHz',
          hz: lookAngles.dopplerVhf145MhzHz,
          maxKhz: 4.5,
          barColor: 'bg-sky-400',
          textColor: 'text-sky-300',
        },
        {
          label: 'UHF 437.8 MHz',
          hz: lookAngles.dopplerUhf437MhzHz,
          maxKhz: 13.5,
          barColor: 'bg-cyan-400',
          textColor: 'text-cyan-300',
        },
        {
          label: 'S-Band 2.2 GHz',
          hz: lookAngles.dopplerSBand2200MhzHz,
          maxKhz: 65,
          barColor: 'bg-violet-400',
          textColor: 'text-violet-300',
        },
      ]
    : [];

  return (
    <div className="hud-panel flex flex-col justify-between rounded-xl p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <Radio className="h-3.5 w-3.5 text-sky-400" />
            <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-200">
              Topocentric Skyplot & RF Doppler
            </h4>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Ground Station: <span className="text-slate-200">{observerName}</span>
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono-tabular text-[10px] font-semibold ${
            visible
              ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/35'
              : 'bg-white/[0.04] text-slate-400 ring-1 ring-white/[0.08]'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              visible ? 'bg-emerald-400' : 'bg-slate-500'
            }`}
          />
          {visible ? 'AOS · IN VIEW' : 'BELOW HORIZON'}
        </span>
      </div>

      <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[200px_1fr]">
        {/* Precision Polar Radar Scope */}
        <div className="relative mx-auto flex items-center justify-center">
          <svg viewBox={`0 0 ${size} ${size}`} className="h-48 w-48 select-none">
            <defs>
              <radialGradient id="radarFace" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#0e1a2e" />
                <stop offset="100%" stopColor="#050912" />
              </radialGradient>
              <linearGradient id="sweepGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor={visible ? 'rgba(16,185,129,0.28)' : 'rgba(56,189,248,0.14)'} />
                <stop offset="100%" stopColor="rgba(56,189,248,0)" />
              </linearGradient>
            </defs>

            {/* Outer Compass Bezel */}
            <circle
              cx={cx}
              cy={cy}
              r={maxR + 8}
              fill="none"
              stroke="rgba(148,163,184,0.12)"
              strokeWidth={1}
            />

            {/* Main Radar Dish */}
            <circle
              cx={cx}
              cy={cy}
              r={maxR}
              fill="url(#radarFace)"
              stroke={visible ? 'rgba(16,185,129,0.45)' : 'rgba(56,189,248,0.32)'}
              strokeWidth={1.25}
            />

            {/* 15° Compass Ticks */}
            {Array.from({ length: 24 }).map((_, i) => {
              const deg = i * 15;
              const rad = ((deg - 90) * Math.PI) / 180;
              const isMajor = deg % 90 === 0;
              const r1 = maxR - (isMajor ? 6 : 3);
              return (
                <line
                  key={deg}
                  x1={cx + r1 * Math.cos(rad)}
                  y1={cy + r1 * Math.sin(rad)}
                  x2={cx + maxR * Math.cos(rad)}
                  y2={cy + maxR * Math.sin(rad)}
                  stroke={isMajor ? 'rgba(148,163,184,0.45)' : 'rgba(148,163,184,0.2)'}
                  strokeWidth={isMajor ? 1.1 : 0.75}
                />
              );
            })}

            {/* Elevation Rings (30°, 60°) */}
            {[30, 60].map((el) => {
              const r = ((90 - el) / 90) * maxR;
              return (
                <g key={el}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill="none"
                    stroke="rgba(148,163,184,0.16)"
                    strokeDasharray="2 3"
                  />
                  <text
                    x={cx + 3}
                    y={cy - r + 9}
                    fill="rgba(148,163,184,0.42)"
                    fontSize={7.5}
                    className="font-mono-tabular"
                  >
                    {el}°
                  </text>
                </g>
              );
            })}

            {/* Crosshair Axes */}
            <line
              x1={cx - maxR}
              y1={cy}
              x2={cx + maxR}
              y2={cy}
              stroke="rgba(148,163,184,0.14)"
            />
            <line
              x1={cx}
              y1={cy - maxR}
              x2={cx}
              y2={cy + maxR}
              stroke="rgba(148,163,184,0.14)"
            />

            {/* Animated Radar Sweep Sector */}
            <g
              className="animate-radar-sweep"
              style={{ transformOrigin: `${cx}px ${cy}px` }}
            >
              <path
                d={`M ${cx} ${cy} L ${cx} ${cy - maxR} A ${maxR} ${maxR} 0 0 1 ${
                  cx + maxR * Math.sin(Math.PI / 4)
                } ${cy - maxR * Math.cos(Math.PI / 4)} Z`}
                fill="url(#sweepGrad)"
              />
              <line
                x1={cx}
                y1={cy}
                x2={cx}
                y2={cy - maxR}
                stroke={visible ? 'rgba(16,185,129,0.55)' : 'rgba(56,189,248,0.35)'}
                strokeWidth={1}
              />
            </g>

            {/* Cardinal Labels */}
            <text x={cx} y={13} textAnchor="middle" fill="#cbd5e1" fontSize={9.5} fontWeight={700} className="font-mono-tabular">
              N
            </text>
            <text x={cx} y={size - 5} textAnchor="middle" fill="#94a3b8" fontSize={9.5} fontWeight={600} className="font-mono-tabular">
              S
            </text>
            <text x={size - 9} y={cy + 3} textAnchor="middle" fill="#94a3b8" fontSize={9.5} fontWeight={600} className="font-mono-tabular">
              E
            </text>
            <text x={9} y={cy + 3} textAnchor="middle" fill="#94a3b8" fontSize={9.5} fontWeight={600} className="font-mono-tabular">
              W
            </text>

            {/* Zenith Center Dot */}
            <circle cx={cx} cy={cy} r={2} fill="rgba(148,163,184,0.45)" />

            {/* Target Vector & Blip */}
            {lookAngles && (
              <g>
                <line
                  x1={cx}
                  y1={cy}
                  x2={satX}
                  y2={satY}
                  stroke={visible ? 'rgba(16,185,129,0.65)' : 'rgba(244,63,94,0.4)'}
                  strokeWidth={1.2}
                  strokeDasharray="3 2"
                />
                <circle
                  cx={satX}
                  cy={satY}
                  r={10}
                  fill={visible ? 'rgba(16,185,129,0.16)' : 'rgba(244,63,94,0.14)'}
                />
                <circle
                  cx={satX}
                  cy={satY}
                  r={4.8}
                  fill={visible ? '#10b981' : '#f43f5e'}
                  stroke="#ffffff"
                  strokeWidth={1.3}
                />
              </g>
            )}
          </svg>
        </div>

        {/* Look-Angle Metrics & RF Doppler Spectrum */}
        {lookAngles ? (
          <div className="space-y-2.5 text-xs font-mono-tabular">
            <div className="grid grid-cols-2 gap-2">
              <div className="hud-inset rounded-lg px-2.5 py-2">
                <div className="text-[9px] uppercase tracking-wider text-slate-500">
                  AZIMUTH
                </div>
                <div className="mt-0.5 text-sm font-semibold text-sky-300">
                  {lookAngles.azimuthDeg.toFixed(1)}°
                </div>
              </div>
              <div className="hud-inset rounded-lg px-2.5 py-2">
                <div className="text-[9px] uppercase tracking-wider text-slate-500">
                  ELEVATION
                </div>
                <div
                  className={`mt-0.5 text-sm font-semibold ${
                    visible ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {lookAngles.elevationDeg >= 0 ? '+' : ''}
                  {lookAngles.elevationDeg.toFixed(1)}°
                </div>
              </div>
            </div>

            <div className="space-y-1.5 rounded-lg hud-inset px-2.5 py-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Target</span>
                <span className="max-w-[140px] truncate font-semibold text-slate-100">
                  {satelliteName}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Slant Range</span>
                <span className="text-slate-100">
                  {lookAngles.slantRangeKm.toLocaleString()} km
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Range Rate (ρ̇)</span>
                <span
                  className={
                    lookAngles.rangeRateKmS < 0
                      ? 'text-emerald-300'
                      : 'text-amber-300'
                  }
                >
                  {lookAngles.rangeRateKmS >= 0 ? '+' : ''}
                  {lookAngles.rangeRateKmS.toFixed(3)} km/s{' '}
                  <span className="text-[9px] opacity-75">
                    {lookAngles.rangeRateKmS < 0 ? 'APP' : 'REC'}
                  </span>
                </span>
              </div>
            </div>

            {/* RF Doppler Shift Bidirectional Bars */}
            <div className="hud-inset rounded-lg p-2.5 text-[11px]">
              <div className="mb-2 flex items-center justify-between text-[9px] uppercase tracking-widest text-slate-400">
                <span>RF Doppler Shift (Δf)</span>
                <span>− / 0 / +</span>
              </div>
              <div className="space-y-2">
                {dopplerBands.map((b) => {
                  const khz = b.hz / 1000;
                  const pct = Math.min(50, (Math.abs(khz) / b.maxKhz) * 50);
                  const isPos = khz >= 0;
                  return (
                    <div key={b.label}>
                      <div className="mb-0.5 flex items-center justify-between text-[10px]">
                        <span className="text-slate-400">{b.label}</span>
                        <span className={`font-semibold ${b.textColor}`}>
                          {isPos ? '+' : ''}
                          {khz.toFixed(2)} kHz
                        </span>
                      </div>
                      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                        <div className="absolute left-1/2 top-0 h-full w-px bg-white/25" />
                        <div
                          className={`absolute top-0 h-full rounded-full transition-all duration-300 ${b.barColor}`}
                          style={{
                            left: isPos ? '50%' : `${50 - pct}%`,
                            width: `${pct}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="hud-inset rounded-lg p-4 text-xs text-slate-400">
            Select a tracked space object to compute live topocentric radar look-angles and RF Doppler shifts.
          </div>
        )}
      </div>
    </div>
  );
}
