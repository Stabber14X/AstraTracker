'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Minus, Play, Pause, Plus, RotateCcw } from 'lucide-react';
import { WORLD_CONTINENTS, categoryColor } from './OrbitalMap2D';
import type {
  GroundTrackPoint,
  ObserverStation,
  SatelliteEphemeris,
  SolarSubpoint,
} from '@/types/astratracker';

interface OrbitalGlobe3DProps {
  satellites: SatelliteEphemeris[];
  selectedNoradId: number | null;
  onSelectSatellite: (noradId: number) => void;
  groundTrack: GroundTrackPoint[];
  solarSubpoint?: SolarSubpoint;
  observer?: ObserverStation;
}

const DEG2RAD = Math.PI / 180;

/**
 * High-DPI Interactive 3D Orthographic Orbital Globe rendered on HTML5 Canvas.
 * Features procedural starfield, solar-vector Rayleigh limb glow, elevated 3D past/future tracks,
 * nadir altitude drop-line, zoom, auto-rotation, and interactive hover tooltips.
 */
export function OrbitalGlobe3D({
  satellites,
  selectedNoradId,
  onSelectSatellite,
  groundTrack,
  solarSubpoint,
  observer,
}: OrbitalGlobe3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rotation, setRotation] = useState({ lon: -40, lat: 20 });
  const [zoom, setZoom] = useState(1);
  const [autoRotate, setAutoRotate] = useState(false);
  const [hoveredSat, setHoveredSat] = useState<{
    sat: SatelliteEphemeris;
    xPct: number;
    yPct: number;
  } | null>(null);

  const dragRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    startLon: number;
    startLat: number;
  }>({ dragging: false, startX: 0, startY: 0, startLon: -40, startLat: 20 });

  const projectedSatsRef = useRef<
    Array<{ sat: SatelliteEphemeris; x: number; y: number }>
  >([]);

  // Deterministic starfield so stars never flicker across re-renders
  const stars = useMemo(() => {
    const arr: Array<{ x: number; y: number; r: number; a: number }> = [];
    let seed = 42197;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let i = 0; i < 190; i++) {
      arr.push({
        x: rand(),
        y: rand(),
        r: rand() > 0.88 ? 1.35 : 0.75,
        a: 0.18 + rand() * 0.55,
      });
    }
    return arr;
  }, []);

  // Gentle auto-rotation loop when enabled
  useEffect(() => {
    if (!autoRotate) return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (!dragRef.current.dragging) {
        setRotation((prev) => ({
          ...prev,
          lon: ((prev.lon + dt * 5.5 + 540) % 360) - 180,
        }));
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [autoRotate]);

  const project3D = (
    lonDeg: number,
    latDeg: number,
    radius: number,
    rotLonDeg: number,
    rotLatDeg: number,
    cx: number,
    cy: number,
  ) => {
    const lam = (lonDeg - rotLonDeg) * DEG2RAD;
    const phi = latDeg * DEG2RAD;
    const phi0 = rotLatDeg * DEG2RAD;

    const x = radius * Math.cos(phi) * Math.sin(lam);
    const y =
      radius *
      (Math.cos(phi0) * Math.sin(phi) -
        Math.sin(phi0) * Math.cos(phi) * Math.cos(lam));
    const z =
      Math.sin(phi0) * Math.sin(phi) +
      Math.cos(phi0) * Math.cos(phi) * Math.cos(lam);

    return { sx: cx + x, sy: cy - y, visible: z > 0, z };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = 1080;
    const H = 520;
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = W / 2;
    const cy = H / 2;
    const R = Math.min(W, H) * 0.375 * zoom;

    // Deep space void background
    ctx.clearRect(0, 0, W, H);
    const bgGrad = ctx.createRadialGradient(cx, cy, R * 0.35, cx, cy, W * 0.65);
    bgGrad.addColorStop(0, '#0a1428');
    bgGrad.addColorStop(0.55, '#050912');
    bgGrad.addColorStop(1, '#03050a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle procedural starfield
    for (const s of stars) {
      ctx.fillStyle = `rgba(226, 238, 255, ${s.a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle equatorial reference orbital ring in space
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Multi-layer Rayleigh Atmospheric Limb Glow
    const outerHalo = ctx.createRadialGradient(cx, cy, R * 0.94, cx, cy, R * 1.24);
    outerHalo.addColorStop(0, 'rgba(56, 189, 248, 0.32)');
    outerHalo.addColorStop(0.45, 'rgba(56, 189, 248, 0.1)');
    outerHalo.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = outerHalo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.24, 0, Math.PI * 2);
    ctx.fill();

    // Earth sphere base
    const sphereGrad = ctx.createRadialGradient(
      cx - R * 0.25,
      cy - R * 0.25,
      R * 0.08,
      cx,
      cy,
      R,
    );
    sphereGrad.addColorStop(0, '#132d54');
    sphereGrad.addColorStop(0.6, '#0a1830');
    sphereGrad.addColorStop(1, '#040914');
    ctx.fillStyle = sphereGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    // Clip to Earth disk
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();

    // Graticule lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
    ctx.lineWidth = 0.75;
    for (let lat = -60; lat <= 60; lat += 30) {
      ctx.beginPath();
      let started = false;
      for (let lon = -180; lon <= 180; lon += 4) {
        const p = project3D(lon, lat, R, rotation.lon, rotation.lat, cx, cy);
        if (p.visible) {
          if (!started) {
            ctx.moveTo(p.sx, p.sy);
            started = true;
          } else {
            ctx.lineTo(p.sx, p.sy);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();
    }
    for (let lon = -180; lon < 180; lon += 30) {
      ctx.beginPath();
      let started = false;
      for (let lat = -85; lat <= 85; lat += 4) {
        const p = project3D(lon, lat, R, rotation.lon, rotation.lat, cx, cy);
        if (p.visible) {
          if (!started) {
            ctx.moveTo(p.sx, p.sy);
            started = true;
          } else {
            ctx.lineTo(p.sx, p.sy);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();
    }

    // Continents
    ctx.fillStyle = '#182c4d';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
    ctx.lineWidth = 0.9;
    for (const poly of WORLD_CONTINENTS) {
      ctx.beginPath();
      let drawn = false;
      for (const [lon, lat] of poly) {
        const p = project3D(lon, lat, R, rotation.lon, rotation.lat, cx, cy);
        if (p.z > -0.1) {
          if (!drawn) {
            ctx.moveTo(p.sx, p.sy);
            drawn = true;
          } else {
            ctx.lineTo(p.sx, p.sy);
          }
        }
      }
      if (drawn) {
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Solar Terminator Shading Overlay synced to live subsolar point
    if (solarSubpoint) {
      const sunProj = project3D(
        solarSubpoint.longitudeDeg,
        solarSubpoint.latitudeDeg,
        R,
        rotation.lon,
        rotation.lat,
        cx,
        cy,
      );
      const sunGrad = ctx.createRadialGradient(
        sunProj.sx,
        sunProj.sy,
        R * 0.08,
        sunProj.sx,
        sunProj.sy,
        R * 1.65,
      );
      sunGrad.addColorStop(0, 'rgba(251, 191, 36, 0.14)');
      sunGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
      sunGrad.addColorStop(0.76, 'rgba(2, 6, 18, 0.42)');
      sunGrad.addColorStop(1, 'rgba(2, 5, 14, 0.78)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    }

    // Inner atmospheric fresnel rim inside sphere
    const innerLimb = ctx.createRadialGradient(cx, cy, R * 0.82, cx, cy, R);
    innerLimb.addColorStop(0, 'rgba(56, 189, 248, 0)');
    innerLimb.addColorStop(1, 'rgba(56, 189, 248, 0.22)');
    ctx.fillStyle = innerLimb;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    // Observer Ground Station
    let observerPoint: { sx: number; sy: number; visible: boolean } | null = null;
    if (observer) {
      const op = project3D(
        observer.longitudeDeg,
        observer.latitudeDeg,
        R,
        rotation.lon,
        rotation.lat,
        cx,
        cy,
      );
      observerPoint = op;
      if (op.visible) {
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(op.sx, op.sy, 6.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#fda4af';
        ctx.beginPath();
        ctx.arc(op.sx, op.sy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    // Crisp Atmospheric Rim Outline
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.48)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();

    // 3D Elevated Orbital Track (Past dashed vs Future glowing solid)
    const drawTrackSlice = (pts: GroundTrackPoint[], stroke: string, dashed: boolean, width: number) => {
      if (pts.length < 2) return;
      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      if (dashed) ctx.setLineDash([4, 4]);
      if (!dashed) {
        ctx.shadowColor = 'rgba(56, 189, 248, 0.6)';
        ctx.shadowBlur = 6;
      }
      ctx.beginPath();
      let started = false;
      for (const pt of pts) {
        const altScale = 1 + Math.min(0.45, pt.altitudeKm / 6378.137 + 0.045);
        const p = project3D(
          pt.longitudeDeg,
          pt.latitudeDeg,
          R * altScale,
          rotation.lon,
          rotation.lat,
          cx,
          cy,
        );
        const distFromCenter = Math.hypot(p.sx - cx, p.sy - cy);
        const occluded = !p.visible && distFromCenter < R;
        if (!occluded) {
          if (!started) {
            ctx.moveTo(p.sx, p.sy);
            started = true;
          } else {
            ctx.lineTo(p.sx, p.sy);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();
      ctx.restore();
    };

    drawTrackSlice(groundTrack.filter((p) => p.isPast), 'rgba(148, 163, 184, 0.42)', true, 1.3);
    drawTrackSlice(groundTrack.filter((p) => !p.isPast), '#38bdf8', false, 2);

    // 3D Elevated Satellites
    const clickable: Array<{ sat: SatelliteEphemeris; x: number; y: number }> = [];
    for (const sat of satellites) {
      const altScale =
        1 + Math.min(0.45, sat.geodetic.altitudeKm / 6378.137 + 0.045);
      const p = project3D(
        sat.geodetic.longitudeDeg,
        sat.geodetic.latitudeDeg,
        R * altScale,
        rotation.lon,
        rotation.lat,
        cx,
        cy,
      );
      const distFromCenter = Math.hypot(p.sx - cx, p.sy - cy);
      if (!p.visible && distFromCenter < R) continue;

      const isSelected = sat.noradId === selectedNoradId;
      const color = categoryColor(sat.category);
      clickable.push({ sat, x: p.sx, y: p.sy });

      if (isSelected) {
        // Nadir altitude drop-line to Earth's surface sub-satellite point
        const subPt = project3D(
          sat.geodetic.longitudeDeg,
          sat.geodetic.latitudeDeg,
          R,
          rotation.lon,
          rotation.lat,
          cx,
          cy,
        );
        if (subPt.visible) {
          ctx.save();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 3]);
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy);
          ctx.lineTo(subPt.sx, subPt.sy);
          ctx.stroke();
          ctx.restore();

          // Sub-satellite surface marker
          ctx.fillStyle = 'rgba(56, 189, 248, 0.75)';
          ctx.beginPath();
          ctx.arc(subPt.sx, subPt.sy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // LOS Link Line from Ground Station if both visible
        if (observerPoint && observerPoint.visible && sat.lookAngles?.isVisibleAboveHorizon) {
          ctx.save();
          ctx.strokeStyle = 'rgba(16, 185, 129, 0.7)';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(observerPoint.sx, observerPoint.sy);
          ctx.lineTo(p.sx, p.sy);
          ctx.stroke();
          ctx.restore();
        }

        // Target Acquisition Ring
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, 11, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, 7.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, isSelected ? 4.6 : 3.2, 0, Math.PI * 2);
      ctx.fill();

      if (isSelected) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }

      if (
        isSelected ||
        sat.noradId === 25544 ||
        sat.noradId === 48274 ||
        sat.noradId === 20580
      ) {
        ctx.font = `${isSelected ? '600 10.5px' : '500 9.5px'} "JetBrains Mono", ui-monospace, monospace`;
        const labelW = ctx.measureText(sat.name).width;
        ctx.fillStyle = isSelected
          ? 'rgba(8, 16, 30, 0.88)'
          : 'rgba(6, 10, 18, 0.65)';
        ctx.fillRect(p.sx + 9, p.sy - 8, labelW + 8, 14);
        ctx.strokeStyle = isSelected
          ? 'rgba(56, 189, 248, 0.5)'
          : 'rgba(148, 163, 184, 0.2)';
        ctx.lineWidth = 0.7;
        ctx.strokeRect(p.sx + 9, p.sy - 8, labelW + 8, 14);

        ctx.fillStyle = isSelected ? '#f8fafc' : '#cbd5e1';
        ctx.fillText(sat.name, p.sx + 13, p.sy + 2.5);
      }
    }
    projectedSatsRef.current = clickable;
  }, [satellites, selectedNoradId, groundTrack, solarSubpoint, observer, rotation, zoom, stars]);

  const centerOnSelected = () => {
    const sel = satellites.find((s) => s.noradId === selectedNoradId);
    if (sel) {
      setRotation({
        lon: sel.geodetic.longitudeDeg,
        lat: Math.max(-65, Math.min(65, sel.geodetic.latitudeDeg)),
      });
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      startLon: rotation.lon,
      startLat: rotation.lat,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();

    if (dragRef.current.dragging) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      setRotation({
        lon: dragRef.current.startLon - dx * (0.4 / zoom),
        lat: Math.max(-80, Math.min(80, dragRef.current.startLat + dy * (0.35 / zoom))),
      });
      setHoveredSat(null);
      return;
    }

    // Hit-test hover
    const mx = ((e.clientX - rect.left) / rect.width) * 1080;
    const my = ((e.clientY - rect.top) / rect.height) * 520;
    let best: { sat: SatelliteEphemeris; dist: number; x: number; y: number } | null = null;
    for (const s of projectedSatsRef.current) {
      const d = Math.hypot(s.x - mx, s.y - my);
      if (d < 15 && (!best || d < best.dist)) {
        best = { sat: s.sat, dist: d, x: s.x, y: s.y };
      }
    }
    if (best) {
      setHoveredSat({
        sat: best.sat,
        xPct: (best.x / 1080) * 100,
        yPct: (best.y / 520) * 100,
      });
    } else {
      setHoveredSat(null);
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const moved =
      Math.hypot(
        e.clientX - dragRef.current.startX,
        e.clientY - dragRef.current.startY,
      ) > 5;
    dragRef.current.dragging = false;
    if (moved) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * 1080;
    const cy = ((e.clientY - rect.top) / rect.height) * 520;

    let best: { noradId: number; dist: number } | null = null;
    for (const s of projectedSatsRef.current) {
      const d = Math.hypot(s.x - cx, s.y - cy);
      if (d < 16 && (!best || d < best.dist)) {
        best = { noradId: s.sat.noradId, dist: d };
      }
    }
    if (best) onSelectSatellite(best.noradId);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    setZoom((prev) =>
      Math.max(0.75, Math.min(1.65, Number((prev - e.deltaY * 0.0008).toFixed(2)))),
    );
  };

  return (
    <div className="hud-panel relative overflow-hidden rounded-xl bg-[#03050a]">
      {/* Top-Left 3D Camera Controls HUD */}
      <div className="absolute left-3 top-3 z-10 flex items-center gap-1 rounded-lg hud-glass p-1">
        <button
          type="button"
          onClick={centerOnSelected}
          className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium text-sky-200 transition hover:bg-sky-500/20"
          title="Center Globe on Locked Target"
        >
          <Crosshair className="h-3.5 w-3.5 text-sky-400" />
          Lock Target
        </button>
        <span className="h-3.5 w-px bg-white/10" />
        <button
          type="button"
          onClick={() => setAutoRotate((v) => !v)}
          className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition ${
            autoRotate
              ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/35'
              : 'text-slate-300 hover:bg-white/[0.06]'
          }`}
          title="Toggle Auto-Orbit Rotation"
        >
          {autoRotate ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          Spin
        </button>
      </div>

      {/* Top-Right Zoom & Reset Controls */}
      <div className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-lg hud-glass p-1">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.65, Number((z + 0.15).toFixed(2))))}
          className="rounded p-1 text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
          title="Zoom In"
          aria-label="Zoom In"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <span className="px-1 font-mono-tabular text-[10px] text-slate-400">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
          className="rounded p-1 text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
          title="Zoom Out"
          aria-label="Zoom Out"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setRotation({ lon: -40, lat: 20 });
          }}
          className="rounded p-1 text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
          title="Reset Camera"
          aria-label="Reset Camera"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Canvas Viewport */}
      <div className="relative">
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            dragRef.current.dragging = false;
            setHoveredSat(null);
          }}
          onWheel={handleWheel}
          className="block aspect-[1080/520] h-auto w-full cursor-grab active:cursor-grabbing"
        />

        {hoveredSat && (
          <div
            className="pointer-events-none absolute z-20 w-48 rounded-lg hud-panel-elevated p-2.5 text-[11px]"
            style={{
              left: `${Math.min(76, Math.max(2, hoveredSat.xPct + 2))}%`,
              top: `${Math.min(68, Math.max(8, hoveredSat.yPct - 4))}%`,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-semibold text-white">
                {hoveredSat.sat.name}
              </span>
              <span className="font-mono-tabular text-[10px] text-slate-400">
                #{hoveredSat.sat.noradId}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between font-mono-tabular text-[10px] text-slate-300">
              <span className="text-emerald-300">
                {hoveredSat.sat.geodetic.altitudeKm.toFixed(0)} km
              </span>
              <span className="text-amber-300">
                {hoveredSat.sat.speedKmS.toFixed(2)} km/s
              </span>
              <span className="text-sky-300">{hoveredSat.sat.elements.orbitRegime}</span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Camera Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] bg-[#070b13] px-4 py-2 text-[11px] text-slate-400">
        <span>Drag to orbit camera · Scroll to zoom · Click spacecraft to lock</span>
        <span className="font-mono-tabular text-[10px] text-slate-400">
          VIEW CENTER {rotation.lat >= 0 ? 'N' : 'S'}
          {Math.abs(rotation.lat).toFixed(1)}° · {rotation.lon >= 0 ? 'E' : 'W'}
          {Math.abs(rotation.lon).toFixed(1)}°
        </span>
      </div>
    </div>
  );
}
