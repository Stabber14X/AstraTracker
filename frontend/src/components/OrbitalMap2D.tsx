'use client';

import React, { useMemo } from 'react';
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

/** Simplified accurate world continent polygons [lon, lat] for crisp vector rendering */
export const WORLD_CONTINENTS: Array<Array<[number, number]>> = [
  // North America
  [
    [-168, 66], [-162, 60], [-145, 60], [-130, 54], [-125, 48], [-124, 40],
    [-117, 32], [-105, 20], [-92, 15], [-83, 9], [-78, 9], [-84, 15],
    [-87, 21], [-97, 22], [-97, 28], [-90, 29], [-82, 25], [-80, 32],
    [-75, 36], [-70, 42], [-66, 45], [-60, 47], [-55, 52], [-64, 59],
    [-78, 62], [-92, 63], [-105, 68], [-128, 70], [-156, 71], [-168, 66],
  ],
  // Greenland
  [
    [-44, 60], [-52, 65], [-56, 72], [-70, 77], [-52, 82], [-28, 82],
    [-18, 75], [-24, 69], [-36, 65], [-44, 60],
  ],
  // South America
  [
    [-79, 9], [-75, 11], [-62, 10], [-50, 1], [-35, -6], [-38, -14],
    [-41, -22], [-49, -28], [-54, -34], [-63, -41], [-68, -54], [-74, -52],
    [-72, -37], [-71, -18], [-81, -5], [-79, 2], [-79, 9],
  ],
  // Europe
  [
    [-9, 37], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 54], [10, 58],
    [5, 61], [15, 68], [28, 71], [42, 68], [52, 64], [48, 52], [39, 47],
    [30, 46], [28, 41], [23, 37], [18, 40], [15, 38], [10, 44], [3, 42],
    [-5, 36], [-9, 37],
  ],
  // UK & Ireland
  [[-6, 50], [-5, 58], [0, 58], [2, 52], [-6, 50]],
  // Africa
  [
    [-17, 15], [-16, 21], [-10, 31], [-5, 36], [10, 37], [15, 32],
    [25, 32], [33, 31], [43, 12], [51, 12], [45, 2], [40, -10],
    [35, -24], [28, -33], [18, -34], [14, -22], [12, -12], [9, 3],
    [2, 6], [-8, 5], [-16, 11], [-17, 15],
  ],
  // Madagascar
  [[44, -25], [49, -12], [50, -16], [47, -25], [44, -25]],
  // Asia
  [
    [35, 36], [42, 42], [50, 40], [54, 46], [62, 54], [60, 66], [72, 72],
    [105, 76], [140, 73], [172, 66], [164, 59], [156, 51], [142, 54],
    [135, 44], [129, 35], [121, 39], [122, 31], [116, 22], [109, 20],
    [108, 12], [103, 2], [99, 14], [91, 22], [80, 15], [77, 8],
    [72, 21], [66, 25], [56, 26], [49, 29], [58, 22], [44, 13],
    [36, 28], [35, 36],
  ],
  // Japan
  [[130, 32], [136, 35], [141, 41], [145, 44], [140, 37], [130, 32]],
  // Indonesia / SE Asia Islands
  [[95, 5], [105, -6], [115, -8], [119, -2], [115, 4], [103, 1], [95, 5]],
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

const WIDTH = 1000;
const HEIGHT = 500;

export function projectEquirect(lon: number, lat: number): [number, number] {
  const x = ((lon + 180) / 360) * WIDTH;
  const y = ((90 - lat) / 180) * HEIGHT;
  return [x, y];
}

export function categoryColor(category: string): string {
  switch (category) {
    case 'stations':
      return '#22d3ee'; // cyan
    case 'science':
      return '#34d399'; // emerald
    case 'weather':
      return '#60a5fa'; // sky
    case 'gnss':
      return '#a78bfa'; // violet
    case 'comms':
      return '#fbbf24'; // amber
    default:
      return '#fb7185'; // rose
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
  const selectedSat = useMemo(
    () => satellites.find((s) => s.noradId === selectedNoradId) ?? null,
    [satellites, selectedNoradId],
  );

  // Build SVG path for Earth's real-time night hemisphere using solar declination & subsolar longitude
  const nightPolygonPath = useMemo(() => {
    if (!solarSubpoint) return '';
    const decRad = (solarSubpoint.declinationDeg * Math.PI) / 180;
    const subLon = solarSubpoint.longitudeDeg;
    const pts: Array<[number, number]> = [];

    for (let lon = -180; lon <= 180; lon += 4) {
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

    // Close polygon over whichever pole is currently in night
    const nightPoleY = solarSubpoint.declinationDeg >= 0 ? HEIGHT : 0;
    const d = [
      `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`,
      ...pts.slice(1).map(([x, y]) => `L ${x.toFixed(1)} ${y.toFixed(1)}`),
      `L ${WIDTH} ${nightPoleY}`,
      `L 0 ${nightPoleY}`,
      'Z',
    ].join(' ');
    return d;
  }, [solarSubpoint]);

  // Split ground track into contiguous segments across ±180° antimeridian
  const trackSegments = useMemo(() => {
    const pastSegs: string[] = [];
    const futureSegs: string[] = [];

    const buildSegments = (pts: GroundTrackPoint[], target: string[]) => {
      let current: string[] = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const prev = i > 0 ? pts[i - 1] : null;
        const [x, y] = projectEquirect(p.longitudeDeg, p.latitudeDeg);

        if (prev && Math.abs(p.longitudeDeg - prev.longitudeDeg) > 180) {
          if (current.length > 1) target.push(current.join(' '));
          current = [`M ${x.toFixed(1)} ${y.toFixed(1)}`];
        } else {
          current.push(
            `${current.length === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`,
          );
        }
      }
      if (current.length > 1) target.push(current.join(' '));
    };

    buildSegments(
      groundTrack.filter((p) => p.isPast),
      pastSegs,
    );
    buildSegments(
      groundTrack.filter((p) => !p.isPast),
      futureSegs,
    );

    return { pastSegs, futureSegs };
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
    for (let brg = 0; brg <= 360; brg += 6) {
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

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-cyan-500/20 bg-[#060d1f] shadow-2xl">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full select-none"
        role="img"
        aria-label="Real-time 2D World Orbital Ground Track Map"
      >
        <defs>
          <radialGradient id="oceanGrad" cx="50%" cy="50%" r="70%">
            <stop offset="0%" stopColor="#0b1833" />
            <stop offset="100%" stopColor="#050a18" />
          </radialGradient>
          <filter id="satGlow">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Ocean Background */}
        <rect x={0} y={0} width={WIDTH} height={HEIGHT} fill="url(#oceanGrad)" />

        {/* Graticule (Lat / Lon grid) */}
        {[-60, -30, 0, 30, 60].map((lat) => {
          const [, y] = projectEquirect(0, lat);
          return (
            <g key={`lat-${lat}`}>
              <line
                x1={0}
                y1={y}
                x2={WIDTH}
                y2={y}
                stroke={lat === 0 ? 'rgba(56,189,248,0.25)' : 'rgba(148,163,184,0.1)'}
                strokeDasharray={lat === 0 ? undefined : '3 4'}
              />
              <text
                x={6}
                y={y - 3}
                fill="rgba(148,163,184,0.45)"
                fontSize={9}
                className="font-mono-tabular"
              >
                {lat === 0 ? 'EQ 0°' : `${lat > 0 ? '+' : ''}${lat}°`}
              </text>
            </g>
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
                stroke={lon === 0 ? 'rgba(56,189,248,0.22)' : 'rgba(148,163,184,0.08)'}
                strokeDasharray={lon === 0 ? undefined : '3 4'}
              />
              <text
                x={x + 3}
                y={HEIGHT - 6}
                fill="rgba(148,163,184,0.4)"
                fontSize={8.5}
                className="font-mono-tabular"
              >
                {lon}°
              </text>
            </g>
          );
        })}

        {/* Continents */}
        {WORLD_CONTINENTS.map((poly, idx) => {
          const pointsStr = poly
            .map(([lon, lat]) => projectEquirect(lon, lat).join(','))
            .join(' ');
          return (
            <polygon
              key={idx}
              points={pointsStr}
              fill="#132342"
              stroke="#2a4878"
              strokeWidth={0.9}
            />
          );
        })}

        {/* Real-time Solar Terminator Night Shadow */}
        {nightPolygonPath && (
          <path
            d={nightPolygonPath}
            fill="rgba(2, 6, 18, 0.56)"
            stroke="rgba(251, 191, 36, 0.35)"
            strokeWidth={1.1}
          />
        )}

        {/* Subsolar Point */}
        {sunXY && (
          <g transform={`translate(${sunXY[0]}, ${sunXY[1]})`}>
            <circle r={11} fill="rgba(251, 191, 36, 0.14)" />
            <circle r={4.5} fill="#fbbf24" stroke="#fef3c7" strokeWidth={1.2} />
            <text
              x={8}
              y={3}
              fill="#fde68a"
              fontSize={9}
              className="font-mono-tabular"
            >
              SUN
            </text>
          </g>
        )}

        {/* Selected Satellite Ground Track (Past & Future) */}
        {trackSegments.pastSegs.map((d, i) => (
          <path
            key={`past-${i}`}
            d={d}
            fill="none"
            stroke="rgba(56, 189, 248, 0.45)"
            strokeWidth={1.5}
            strokeDasharray="4 4"
          />
        ))}
        {trackSegments.futureSegs.map((d, i) => (
          <path
            key={`fut-${i}`}
            d={d}
            fill="none"
            stroke="#22d3ee"
            strokeWidth={2}
            filter="url(#satGlow)"
          />
        ))}

        {/* Selected Satellite Horizon Footprint */}
        {footprintPaths.map((d, i) => (
          <path
            key={`fp-${i}`}
            d={d}
            fill="rgba(34, 211, 238, 0.08)"
            stroke="rgba(34, 211, 238, 0.65)"
            strokeWidth={1.2}
            strokeDasharray="3 3"
          />
        ))}

        {/* Observer Ground Station Reticle */}
        {obsXY && observer && (
          <g transform={`translate(${obsXY[0]}, ${obsXY[1]})`}>
            <circle
              r={9}
              fill="none"
              stroke="#f43f5e"
              strokeWidth={1.2}
              strokeDasharray="2 2"
            />
            <line x1={-6} y1={0} x2={6} y2={0} stroke="#f43f5e" strokeWidth={1.2} />
            <line x1={0} y1={-6} x2={0} y2={6} stroke="#f43f5e" strokeWidth={1.2} />
            <circle r={2.2} fill="#fda4af" />
            <text
              x={11}
              y={-6}
              fill="#fda4af"
              fontSize={9.5}
              fontWeight={600}
              className="font-mono-tabular"
            >
              {observer.name}
            </text>
          </g>
        )}

        {/* Live Satellite Markers */}
        {satellites.map((sat) => {
          const [x, y] = projectEquirect(
            sat.geodetic.longitudeDeg,
            sat.geodetic.latitudeDeg,
          );
          const isSelected = sat.noradId === selectedNoradId;
          const color = categoryColor(sat.category);
          return (
            <g
              key={sat.noradId}
              transform={`translate(${x}, ${y})`}
              className="cursor-pointer"
              onClick={() => onSelectSatellite(sat.noradId)}
            >
              {isSelected && (
                <>
                  <circle
                    r={13}
                    fill="none"
                    stroke="#22d3ee"
                    strokeWidth={1.4}
                    opacity={0.8}
                  />
                  <circle r={7} fill="rgba(34,211,238,0.22)" />
                </>
              )}
              <circle
                r={isSelected ? 4.5 : 3.2}
                fill={color}
                stroke={isSelected ? '#ffffff' : '#050914'}
                strokeWidth={isSelected ? 1.5 : 0.8}
                filter={isSelected ? 'url(#satGlow)' : undefined}
              />
              {(isSelected ||
                sat.noradId === 25544 ||
                sat.noradId === 48274 ||
                sat.noradId === 20580) && (
                <text
                  x={8}
                  y={3}
                  fill={isSelected ? '#f8fafc' : '#cbd5e1'}
                  fontSize={isSelected ? 10.5 : 8.5}
                  fontWeight={isSelected ? 700 : 500}
                  className="font-mono-tabular"
                >
                  {sat.name}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Map Legend Overlay */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-cyan-500/15 bg-[#081022]/95 px-4 py-2 text-[11px] text-slate-300">
        <div className="flex flex-wrap items-center gap-3">
          {[
            ['stations', 'Stations'],
            ['science', 'Science'],
            ['weather', 'Weather'],
            ['gnss', 'GNSS'],
            ['comms', 'Comms'],
          ].map(([key, label]) => (
            <span key={key} className="flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: categoryColor(key) }}
              />
              {label}
            </span>
          ))}
          <span className="flex items-center gap-1.5 text-amber-300">
            <span className="inline-block h-2 w-2 rounded-full bg-amber-400" />
            Solar Terminator
          </span>
          <span className="flex items-center gap-1.5 text-rose-300">
            <span className="inline-block h-2 w-2 rounded-full bg-rose-400" />
            Ground Station
          </span>
        </div>
        <div className="font-mono-tabular text-slate-400">
          Equirectangular WGS-84 • Click any spacecraft to lock telemetry
        </div>
      </div>
    </div>
  );
}
