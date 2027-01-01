'use client';

import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Layers, Sun as SunIcon, Tag, Target } from 'lucide-react';
import type {
  GroundTrackPoint,
  ObserverStation,
  SatelliteEphemeris,
  SolarSubpoint,
} from '@/types/astratracker';

interface OrbitalMap2DProps {
  satellites: SatelliteEphemeris[];
  selectedNoradId: number | null;
  onSelectSatellite: (noradId: number) => void;
  groundTrack: GroundTrackPoint[];
  solarSubpoint?: SolarSubpoint;
  observer?: ObserverStation;
}

/** Refined vector world continent polygons [lon, lat] for crisp cartographic rendering */
export const WORLD_CONTINENTS: Array<Array<[number, number]>> = [
  // North America
  [
    [-168, 66], [-164, 60], [-152, 58], [-141, 60], [-131, 55], [-125, 49],
    [-124, 41], [-120, 34], [-115, 31], [-110, 24], [-104, 19], [-93, 15],
    [-85, 10], [-79, 8], [-78, 9], [-83, 14], [-88, 17], [-87, 21],
    [-90, 21], [-96, 19], [-98, 25], [-95, 29], [-89, 30], [-83, 29],
    [-81, 25], [-80, 31], [-75, 35], [-74, 40], [-70, 42], [-66, 45],
    [-60, 46], [-56, 51], [-62, 58], [-72, 62], [-78, 62], [-86, 60],
    [-94, 62], [-96, 68], [-115, 69], [-134, 70], [-156, 71], [-165, 68],
    [-168, 66],
  ],
  // Baffin / Arctic Islands
  [[-84, 73], [-75, 72], [-64, 66], [-72, 63], [-80, 68], [-84, 73]],
  // Cuba
  [[-84.5, 22], [-79.5, 22.8], [-74.5, 20.2], [-77.5, 19.9], [-82.5, 21.6], [-84.5, 22]],
  // Greenland
  [
    [-44, 60], [-51, 64], [-55, 71], [-68, 76], [-56, 82], [-30, 83],
    [-18, 76], [-22, 70], [-34, 65], [-44, 60],
  ],
  // Iceland
  [[-24, 65], [-19, 66.2], [-14, 65], [-18, 63.5], [-24, 65]],
  // South America
  [
    [-79, 9], [-75, 11], [-69, 12], [-62, 10], [-52, 4], [-48, 0],
    [-35, -6], [-38, -14], [-41, -22], [-48, -26], [-53, -34], [-62, -39],
    [-65, -45], [-68, -54], [-73, -53], [-75, -44], [-72, -35], [-71, -18],
    [-81, -5], [-79, 2], [-79, 9],
  ],
  // Europe
  [
    [-9, 37], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 54], [10, 58],
    [5, 61], [12, 66], [20, 70], [31, 70], [42, 67], [52, 64], [50, 52],
    [40, 46], [30, 46], [28, 41], [23, 37], [19, 40], [16, 40], [13, 45],
    [9, 44], [5, 43], [0, 39], [-5, 36], [-9, 37],
  ],
  // UK & Ireland
  [[-6, 50], [-5, 58], [0, 58], [2, 52], [-6, 50]],
  [[-10, 52], [-9.5, 55], [-6, 55], [-6.5, 52], [-10, 52]],
  // Africa
  [
    [-17, 15], [-16, 21], [-10, 31], [-5, 36], [10, 37], [12, 33],
    [20, 32], [32, 31], [38, 22], [43, 12], [51, 12], [46, 3],
    [40, -10], [35, -24], [28, -33], [19, -35], [15, -25], [12, -13],
    [9, 3], [2, 6], [-8, 5], [-16, 11], [-17, 15],
  ],
  // Madagascar
  [[44, -25], [49, -12], [50, -16], [47, -25], [44, -25]],
  // Asia
  [
    [27, 40], [36, 41], [42, 42], [50, 40], [54, 46], [62, 54], [60, 66],
    [72, 72], [104, 77], [138, 73], [170, 67], [178, 65], [163, 59],
    [157, 51], [142, 54], [136, 45], [129, 35], [126, 38], [121, 39],
    [122, 31], [116, 22], [109, 20], [108, 12], [103, 2], [99, 14],
    [91, 22], [80, 15], [77, 8], [72, 21], [66, 25], [56, 26],
    [49, 29], [58, 22], [53, 16], [44, 13], [36, 28], [35, 36], [27, 40],
  ],
  // Japan
  [[130, 31], [136, 34], [141, 40], [145, 44], [140, 38], [134, 34], [130, 31]],
  // Taiwan & Philippines
  [[120.2, 22], [121.8, 25.1], [121.2, 22.5], [120.2, 22]],
  [[120, 18], [122.5, 16], [125.5, 8], [123, 7], [120.5, 14], [120, 18]],
  // Indonesia / Borneo / New Guinea
  [[95, 5], [105, -6], [115, -8], [118, -7], [105, -4], [99, 2], [95, 5]],
  [[109, 1], [117, 6], [118, -2], [111, -3], [109, 1]],
  [[132, -2], [141, -3], [150, -10], [144, -8], [136, -5], [132, -2]],
  // Australia
  [
    [114, -22], [122, -17], [131, -12], [136, -15], [142, -11], [149, -21],
    [153, -28], [150, -37], [140, -38], [131, -32], [115, -34], [113, -26],
    [114, -22],
  ],
  // New Zealand
  [[167, -46], [173, -41], [178, -37], [174, -35], [166, -45], [167, -46]],
  // Antarctica
  [
    [-180, -72], [-140, -74], [-90, -72], [-60, -64], [-20, -71], [30, -69],
    [80, -68], [130, -66], [170, -72], [180, -74], [180, -88], [-180, -88],
  ],
];

const WIDTH = 1080;
const HEIGHT = 520;

export function projectEquirect(lon: number, lat: number): [number, number] {
  const x = ((lon + 180) / 360) * WIDTH;
  const y = ((90 - lat) / 180) * HEIGHT;
  return [x, y];
}

export function categoryColor(category: string): string {
  switch (category) {
    case 'stations':
      return '#38bdf8'; // telemetry sky-cyan
    case 'science':
      return '#10b981'; // nominal emerald
    case 'weather':
      return '#60a5fa'; // cobalt blue
    case 'gnss':
      return '#a78bfa'; // orbital violet
    case 'comms':
      return '#f59e0b'; // caution amber
    default:
      return '#f43f5e'; // critical rose
  }
}

export function OrbitalMap2D({
  satellites,
  selectedNoradId,
  onSelectSatellite,
  groundTrack,
  solarSubpoint,
  observer,
}: OrbitalMap2DProps) {
  const [showTerminator, setShowTerminator] = useState(true);
  const [showFootprint, setShowFootprint] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [hoveredSat, setHoveredSat] = useState<SatelliteEphemeris | null>(null);

  const selectedSat = useMemo(
    () => satellites.find((s) => s.noradId === selectedNoradId) ?? null,
    [satellites, selectedNoradId],
  );

  // Build SVG path for Earth's real-time night hemisphere + crisp terminator curve
  const { nightPolygonPath, terminatorLinePath } = useMemo(() => {
    if (!solarSubpoint) return { nightPolygonPath: '', terminatorLinePath: '' };
    const decRad = (solarSubpoint.declinationDeg * Math.PI) / 180;
    const subLon = solarSubpoint.longitudeDeg;
    const pts: Array<[number, number]> = [];

    for (let lon = -180; lon <= 180; lon += 3) {
      const hourAngleRad = ((lon - subLon) * Math.PI) / 180;
      const tanDec = Math.tan(decRad);
      const latRad =
        Math.abs(tanDec) < 1e-4
          ? Math.cos(hourAngleRad) >= 0
            ? -Math.PI / 2
            : Math.PI / 2
          : Math.atan(-Math.cos(hourAngleRad) / tanDec);
      const latDeg = (latRad * 180) / Math.PI;
      pts.push(projectEquirect(lon, latDeg));
    }

    const line = [
      `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`,
      ...pts.slice(1).map(([x, y]) => `L ${x.toFixed(1)} ${y.toFixed(1)}`),
    ].join(' ');

    const nightPoleY = solarSubpoint.declinationDeg >= 0 ? HEIGHT + 20 : -20;
    const poly = [
      line,
      `L ${WIDTH + 20} ${nightPoleY}`,
      `L -20 ${nightPoleY}`,
      'Z',
    ].join(' ');
    return { nightPolygonPath: poly, terminatorLinePath: line };
  }, [solarSubpoint]);

  // Split ground track into contiguous segments across ±180° antimeridian + direction arrows
  const trackData = useMemo(() => {
    const pastSegs: string[] = [];
    const futureSegs: string[] = [];
    const futureArrows: Array<{ x: number; y: number; angle: number }> = [];

    const buildSegments = (pts: GroundTrackPoint[], target: string[], collectArrows: boolean) => {
      let current: string[] = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const prev = i > 0 ? pts[i - 1] : null;
        const [x, y] = projectEquirect(p.longitudeDeg, p.latitudeDeg);

        if (prev && Math.abs(p.longitudeDeg - prev.longitudeDeg) > 180) {
          if (current.length > 1) target.push(current.join(' '));
          current = [`M ${x.toFixed(1)} ${y.toFixed(1)}`];
        } else {
          if (collectArrows && prev && i % 16 === 8) {
            const [px, py] = projectEquirect(prev.longitudeDeg, prev.latitudeDeg);
            const angle = (Math.atan2(y - py, x - px) * 180) / Math.PI;
            futureArrows.push({ x, y, angle });
          }
          current.push(
            `${current.length === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`,
          );
        }
      }
      if (current.length > 1) target.push(current.join(' '));
    };

    buildSegments(groundTrack.filter((p) => p.isPast), pastSegs, false);
    buildSegments(groundTrack.filter((p) => !p.isPast), futureSegs, true);

    return { pastSegs, futureSegs, futureArrows };
  }, [groundTrack]);

  // Compute geodesic visibility footprint polygon around selected satellite
  const footprintPaths = useMemo(() => {
    if (!selectedSat) return [];
    const lat0 = (selectedSat.geodetic.latitudeDeg * Math.PI) / 180;
    const lon0 = (selectedSat.geodetic.longitudeDeg * Math.PI) / 180;
    const angularRadius = Math.min(
      Math.PI / 2.2,
      selectedSat.footprintRadiusKm / 6378.137,
    );

    const pts: Array<{ lon: number; lat: number }> = [];
    for (let brg = 0; brg <= 360; brg += 5) {
      const b = (brg * Math.PI) / 180;
      const lat = Math.asin(
        Math.sin(lat0) * Math.cos(angularRadius) +
          Math.cos(lat0) * Math.sin(angularRadius) * Math.cos(b),
      );
      const lon =
        lon0 +
        Math.atan2(
          Math.sin(b) * Math.sin(angularRadius) * Math.cos(lat0),
          Math.cos(angularRadius) - Math.sin(lat0) * Math.sin(lat),
        );
      let lonDeg = (lon * 180) / Math.PI;
      lonDeg = ((lonDeg + 540) % 360) - 180;
      pts.push({ lon: lonDeg, lat: (lat * 180) / Math.PI });
    }

    const segments: string[] = [];
    let current: string[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = i > 0 ? pts[i - 1] : null;
      const [x, y] = projectEquirect(p.lon, p.lat);
      if (prev && Math.abs(p.lon - prev.lon) > 180) {
        if (current.length > 1) segments.push(current.join(' '));
        current = [`M ${x.toFixed(1)} ${y.toFixed(1)}`];
      } else {
        current.push(
          `${current.length === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`,
        );
      }
    }
    if (current.length > 1) segments.push(current.join(' '));
    return segments;
  }, [selectedSat]);

  const sunXY = solarSubpoint
    ? projectEquirect(solarSubpoint.longitudeDeg, solarSubpoint.latitudeDeg)
    : null;
  const obsXY = observer
    ? projectEquirect(observer.longitudeDeg, observer.latitudeDeg)
    : null;

  const hoveredXY = hoveredSat
    ? projectEquirect(hoveredSat.geodetic.longitudeDeg, hoveredSat.geodetic.latitudeDeg)
    : null;

  return (
    <div className="hud-panel relative w-full overflow-hidden rounded-xl">
      {/* Floating Top-Left Layer Controls HUD */}
      <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-1 rounded-lg hud-glass px-1.5 py-1">
        <span className="hidden items-center gap-1 px-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400 sm:inline-flex">
          <Layers className="h-3 w-3 text-sky-400" />
          Layers
        </span>
        {[
          { label: 'Terminator', active: showTerminator, toggle: () => setShowTerminator((v) => !v), icon: SunIcon },
          { label: 'Footprint', active: showFootprint, toggle: () => setShowFootprint((v) => !v), icon: Target },
          { label: 'Grid', active: showGrid, toggle: () => setShowGrid((v) => !v), icon: showGrid ? Eye : EyeOff },
          { label: 'Labels', active: showLabels, toggle: () => setShowLabels((v) => !v), icon: Tag },
        ].map(({ label, active, toggle, icon: Icon }) => (
          <button
            key={label}
            type="button"
            onClick={toggle}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-medium transition ${
              active
                ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/35'
                : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
            }`}
          >
            <Icon className="h-3 w-3" />
            {label}
          </button>
        ))}
      </div>

      {/* Floating Top-Right Selected Target Quick Telemetry HUD */}
      {selectedSat && (
        <div className="pointer-events-none absolute right-3 top-3 z-10 hidden items-center gap-3 rounded-lg hud-glass px-3 py-1.5 font-mono-tabular text-[10px] md:flex">
          <div className="flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: categoryColor(selectedSat.category) }}
            />
            <span className="font-semibold text-slate-100">{selectedSat.name}</span>
          </div>
          <span className="text-slate-500">|</span>
          <span className="text-sky-300">
            {selectedSat.geodetic.latitudeDeg >= 0 ? 'N' : 'S'}
            {Math.abs(selectedSat.geodetic.latitudeDeg).toFixed(2)}°{' '}
            {selectedSat.geodetic.longitudeDeg >= 0 ? 'E' : 'W'}
            {Math.abs(selectedSat.geodetic.longitudeDeg).toFixed(2)}°
          </span>
          <span className="text-emerald-300">
            {selectedSat.geodetic.altitudeKm.toFixed(1)} km
          </span>
          <span className="text-amber-300">
            {selectedSat.speedKmS.toFixed(2)} km/s
          </span>
        </div>
      )}

      {/* Main Cartographic SVG Viewport */}
      <div className="relative bg-[#040811]">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="block h-auto w-full select-none"
          role="img"
          aria-label="Real-time 2D World Orbital Ground Track Map"
        >
          <defs>
            <radialGradient id="oceanGradV2" cx="50%" cy="46%" r="72%">
              <stop offset="0%" stopColor="#0b1526" />
              <stop offset="65%" stopColor="#070e1a" />
              <stop offset="100%" stopColor="#04070e" />
            </radialGradient>
            <linearGradient id="landGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#16243b" />
              <stop offset="100%" stopColor="#101b2e" />
            </linearGradient>
            <filter id="satGlowV2" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="2.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="twilightBlur" x="-10%" y="-10%" width="120%" height="120%">
              <feGaussianBlur stdDeviation="9" />
            </filter>
            <clipPath id="mapFrameClip">
              <rect x={0} y={0} width={WIDTH} height={HEIGHT} />
            </clipPath>
          </defs>

          <g clipPath="url(#mapFrameClip)">
            {/* Deep Ocean Canvas */}
            <rect x={0} y={0} width={WIDTH} height={HEIGHT} fill="url(#oceanGradV2)" />

            {/* Subtle Graticule & Tropics */}
            {showGrid && (
              <g>
                {[-60, -30, 0, 30, 60].map((lat) => {
                  const [, y] = projectEquirect(0, lat);
                  return (
                    <g key={`lat-${lat}`}>
                      <line
                        x1={0}
                        y1={y}
                        x2={WIDTH}
                        y2={y}
                        stroke={
                          lat === 0
                            ? 'rgba(56, 189, 248, 0.24)'
                            : 'rgba(148, 163, 184, 0.08)'
                        }
                        strokeWidth={lat === 0 ? 1 : 0.75}
                        strokeDasharray={lat === 0 ? undefined : '2 5'}
                      />
                      <text
                        x={8}
                        y={y - 4}
                        fill="rgba(148, 163, 184, 0.48)"
                        fontSize={8.5}
                        className="font-mono-tabular"
                      >
                        {lat === 0 ? 'EQ 0°' : `${lat > 0 ? '+' : ''}${lat}°`}
                      </text>
                    </g>
                  );
                })}
                {/* Tropic of Cancer & Capricorn */}
                {[-23.44, 23.44].map((lat) => {
                  const [, y] = projectEquirect(0, lat);
                  return (
                    <line
                      key={`tropic-${lat}`}
                      x1={0}
                      y1={y}
                      x2={WIDTH}
                      y2={y}
                      stroke="rgba(245, 158, 11, 0.08)"
                      strokeWidth={0.7}
                      strokeDasharray="1 6"
                    />
                  );
                })}
                {[-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150].map((lon) => {
                  const [x] = projectEquirect(lon, 0);
                  return (
                    <g key={`lon-${lon}`}>
                      <line
                        x1={x}
                        y1={0}
                        x2={x}
                        y2={HEIGHT}
                        stroke={
                          lon === 0
                            ? 'rgba(56, 189, 248, 0.2)'
                            : 'rgba(148, 163, 184, 0.07)'
                        }
                        strokeWidth={lon === 0 ? 1 : 0.75}
                        strokeDasharray={lon === 0 ? undefined : '2 5'}
                      />
                      <text
                        x={x + 4}
                        y={HEIGHT - 7}
                        fill="rgba(148, 163, 184, 0.42)"
                        fontSize={8.5}
                        className="font-mono-tabular"
                      >
                        {lon === 0 ? '0° PM' : `${lon > 0 ? '+' : ''}${lon}°`}
                      </text>
                    </g>
                  );
                })}
              </g>
            )}

            {/* Continents with Subtle Coastal Shelf Outline */}
            <g>
              {WORLD_CONTINENTS.map((poly, idx) => {
                const pointsStr = poly
                  .map(([lon, lat]) => projectEquirect(lon, lat).join(','))
                  .join(' ');
                return (
                  <polygon
                    key={idx}
                    points={pointsStr}
                    fill="url(#landGrad)"
                    stroke="#2b456d"
                    strokeWidth={0.95}
                    strokeLinejoin="round"
                  />
                );
              })}
            </g>

            {/* Real-time Solar Terminator with Smooth Atmospheric Twilight Band */}
            {showTerminator && nightPolygonPath && (
              <g>
                <path
                  d={nightPolygonPath}
                  fill="rgba(2, 5, 13, 0.56)"
                  filter="url(#twilightBlur)"
                />
                <path
                  d={terminatorLinePath}
                  fill="none"
                  stroke="rgba(245, 158, 11, 0.45)"
                  strokeWidth={1.1}
                  strokeDasharray="4 4"
                />
              </g>
            )}

            {/* Subsolar Point Beacon */}
            {showTerminator && sunXY && (
              <g transform={`translate(${sunXY[0]}, ${sunXY[1]})`}>
                <circle r={18} fill="rgba(245, 158, 11, 0.08)" />
                <circle r={10} fill="rgba(245, 158, 11, 0.16)" />
                <circle r={4} fill="#fbbf24" stroke="#fef3c7" strokeWidth={1.2} />
                <text
                  x={12}
                  y={3}
                  fill="#fcd34d"
                  fontSize={8.5}
                  fontWeight={600}
                  className="font-mono-tabular"
                >
                  SUBSOLAR
                </text>
              </g>
            )}

            {/* Selected Satellite Horizon Footprint */}
            {showFootprint &&
              footprintPaths.map((d, i) => (
                <path
                  key={`fp-${i}`}
                  d={d}
                  fill="rgba(56, 189, 248, 0.075)"
                  stroke="rgba(56, 189, 248, 0.55)"
                  strokeWidth={1.15}
                  strokeDasharray="4 3"
                />
              ))}

            {/* Selected Satellite Ground Track (Past & Future) */}
            {trackData.pastSegs.map((d, i) => (
              <path
                key={`past-${i}`}
                d={d}
                fill="none"
                stroke="rgba(148, 163, 184, 0.42)"
                strokeWidth={1.4}
                strokeDasharray="3 4"
              />
            ))}
            {trackData.futureSegs.map((d, i) => (
              <path
                key={`fut-${i}`}
                d={d}
                fill="none"
                stroke="#38bdf8"
                strokeWidth={2}
                filter="url(#satGlowV2)"
              />
            ))}
            {/* Direction Arrows Along Future Ground Track */}
            {trackData.futureArrows.map((arr, idx) => (
              <polygon
                key={`arr-${idx}`}
                points="-4,-2.8 4,0 -4,2.8"
                fill="#7dd3fc"
                transform={`translate(${arr.x.toFixed(1)}, ${arr.y.toFixed(1)}) rotate(${arr.angle.toFixed(1)})`}
                opacity={0.85}
              />
            ))}

            {/* Observer Ground Station Reticle */}
            {obsXY && observer && (
              <g transform={`translate(${obsXY[0]}, ${obsXY[1]})`}>
                <circle
                  r={11}
                  fill="rgba(244, 63, 94, 0.08)"
                  stroke="rgba(244, 63, 94, 0.65)"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
                <line x1={-7} y1={0} x2={-3} y2={0} stroke="#fb7185" strokeWidth={1.2} />
                <line x1={3} y1={0} x2={7} y2={0} stroke="#fb7185" strokeWidth={1.2} />
                <line x1={0} y1={-7} x2={0} y2={-3} stroke="#fb7185" strokeWidth={1.2} />
                <line x1={0} y1={3} x2={0} y2={7} stroke="#fb7185" strokeWidth={1.2} />
                <circle r={2.2} fill="#fda4af" />
                {showLabels && (
                  <g transform="translate(13, -6)">
                    <rect
                      x={-3}
                      y={-9}
                      width={observer.name.length * 5.6 + 8}
                      height={13}
                      rx={2}
                      fill="rgba(6, 10, 18, 0.8)"
                      stroke="rgba(244, 63, 94, 0.35)"
                      strokeWidth={0.7}
                    />
                    <text
                      x={1}
                      y={0.5}
                      fill="#fda4af"
                      fontSize={8.5}
                      fontWeight={600}
                      className="font-mono-tabular"
                    >
                      {observer.name}
                    </text>
                  </g>
                )}
              </g>
            )}

            {/* Live Satellite Markers */}
            {satellites.map((sat) => {
              const [x, y] = projectEquirect(
                sat.geodetic.longitudeDeg,
                sat.geodetic.latitudeDeg,
              );
              const isSelected = sat.noradId === selectedNoradId;
              const isHovered = hoveredSat?.noradId === sat.noradId;
              const color = categoryColor(sat.category);
              const important =
                isSelected ||
                sat.noradId === 25544 ||
                sat.noradId === 48274 ||
                sat.noradId === 20580;

              return (
                <g
                  key={sat.noradId}
                  transform={`translate(${x}, ${y})`}
                  className="cursor-pointer"
                  onClick={() => onSelectSatellite(sat.noradId)}
                  onMouseEnter={() => setHoveredSat(sat)}
                  onMouseLeave={() => setHoveredSat(null)}
                >
                  {/* Larger transparent hit area for easy clicking */}
                  <circle r={11} fill="transparent" />

                  {/* Selected Acquisition Reticle Brackets */}
                  {isSelected && (
                    <g>
                      <circle
                        r={15}
                        fill="none"
                        stroke="rgba(56, 189, 248, 0.45)"
                        strokeWidth={1}
                        strokeDasharray="3 3"
                      />
                      <circle r={8} fill="rgba(56, 189, 248, 0.16)" />
                      {/* Precision Corner Brackets */}
                      <path
                        d="M -11 -6 L -11 -11 L -6 -11 M 6 -11 L 11 -11 L 11 -6 M 11 6 L 11 11 L 6 11 M -6 11 L -11 11 L -11 6"
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth={1.3}
                      />
                    </g>
                  )}

                  {isHovered && !isSelected && (
                    <circle
                      r={9}
                      fill="rgba(255, 255, 255, 0.08)"
                      stroke="rgba(255, 255, 255, 0.55)"
                      strokeWidth={1}
                    />
                  )}

                  <circle
                    r={isSelected ? 4.4 : isHovered ? 4 : 3}
                    fill={color}
                    stroke={isSelected ? '#ffffff' : '#05070c'}
                    strokeWidth={isSelected ? 1.5 : 0.9}
                    filter={isSelected ? 'url(#satGlowV2)' : undefined}
                  />

                  {showLabels && important && (
                    <g transform="translate(11, 3)">
                      <rect
                        x={-3}
                        y={-9}
                        width={sat.name.length * 5.8 + 8}
                        height={13}
                        rx={2}
                        fill={
                          isSelected
                            ? 'rgba(8, 18, 34, 0.92)'
                            : 'rgba(6, 10, 18, 0.72)'
                        }
                        stroke={
                          isSelected
                            ? 'rgba(56, 189, 248, 0.5)'
                            : 'rgba(148, 163, 184, 0.18)'
                        }
                        strokeWidth={0.7}
                      />
                      <text
                        x={1}
                        y={0.5}
                        fill={isSelected ? '#f8fafc' : '#cbd5e1'}
                        fontSize={isSelected ? 9.5 : 8.5}
                        fontWeight={isSelected ? 700 : 500}
                        className="font-mono-tabular"
                      >
                        {sat.name}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Interactive Hover Telemetry Tooltip */}
        {hoveredSat && hoveredXY && (
          <div
            className="pointer-events-none absolute z-20 w-52 rounded-lg hud-panel-elevated p-2.5 text-[11px] shadow-2xl"
            style={{
              left: `${Math.min(76, Math.max(2, (hoveredXY[0] / WIDTH) * 100 + 2))}%`,
              top: `${Math.min(68, Math.max(8, (hoveredXY[1] / HEIGHT) * 100 - 4))}%`,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-semibold text-white">
                {hoveredSat.name}
              </span>
              <span className="font-mono-tabular text-[10px] text-slate-400">
                #{hoveredSat.noradId}
              </span>
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 font-mono-tabular text-[10px]">
              <div className="rounded bg-white/[0.04] px-1.5 py-1">
                <div className="text-[9px] text-slate-500">ALTITUDE</div>
                <div className="text-emerald-300">
                  {hoveredSat.geodetic.altitudeKm.toFixed(1)} km
                </div>
              </div>
              <div className="rounded bg-white/[0.04] px-1.5 py-1">
                <div className="text-[9px] text-slate-500">VELOCITY</div>
                <div className="text-amber-300">
                  {hoveredSat.speedKmS.toFixed(2)} km/s
                </div>
              </div>
            </div>
            <div className="mt-1.5 flex items-center justify-between font-mono-tabular text-[10px] text-slate-400">
              <span>
                {hoveredSat.elements.orbitRegime} · Inc {hoveredSat.elements.inclinationDeg}°
              </span>
              <span
                className={
                  hoveredSat.illumination === 'SUNLIT'
                    ? 'text-amber-300'
                    : 'text-slate-500'
                }
              >
                {hoveredSat.illumination}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Cartographic Legend Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] bg-[#070b13] px-4 py-2 text-[11px] text-slate-400">
        <div className="flex flex-wrap items-center gap-3.5">
          {[
            ['stations', 'Stations'],
            ['science', 'Science'],
            ['weather', 'Weather'],
            ['gnss', 'GNSS'],
            ['comms', 'Comms'],
          ].map(([key, label]) => (
            <span key={key} className="flex items-center gap-1.5 text-slate-300">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: categoryColor(key) }}
              />
              {label}
            </span>
          ))}
          <span className="hidden h-3 w-px bg-white/10 sm:inline-block" />
          <span className="flex items-center gap-1.5 text-amber-300/90">
            <span className="inline-block h-1.5 w-3 rounded-full bg-amber-400/70" />
            Solar Terminator
          </span>
          <span className="flex items-center gap-1.5 text-rose-300/90">
            <span className="inline-block h-2 w-2 rounded-full border border-rose-400 bg-rose-400/40" />
            Ground Station
          </span>
        </div>
        <div className="font-mono-tabular text-[10px] text-slate-500">
          WGS-84 EQUIRECTANGULAR · CLICK OBJECT TO LOCK
        </div>
      </div>
    </div>
  );
}
