'use client';

import React, { useEffect, useRef, useState } from 'react';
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
 * Interactive 3D Orthographic Orbital Globe rendered on HTML5 Canvas.
 * Supports drag-to-rotate, live 3D elevated orbital ground tracks, Earth solar shading,
 * and click-to-select spacecraft with zero external API tokens.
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
  const dragRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    startLon: number;
    startLat: number;
  }>({ dragging: false, startX: 0, startY: 0, startLon: -40, startLat: 20 });

  const projectedSatsRef = useRef<
    Array<{ noradId: number; x: number; y: number }>
  >([]);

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

    const W = canvas.width;
    const H = canvas.height;
    const cx = W / 2;
    const cy = H / 2;
    const R = Math.min(W, H) * 0.39;

    // Deep space background
    ctx.clearRect(0, 0, W, H);
    const bgGrad = ctx.createRadialGradient(cx, cy, R * 0.4, cx, cy, W * 0.6);
    bgGrad.addColorStop(0, '#0a1630');
    bgGrad.addColorStop(1, '#040711');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle atmospheric limb halo
    const haloGrad = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.18);
    haloGrad.addColorStop(0, 'rgba(56, 189, 248, 0.25)');
    haloGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.18, 0, Math.PI * 2);
    ctx.fill();

    // Earth sphere base
    const sphereGrad = ctx.createRadialGradient(
      cx - R * 0.28,
      cy - R * 0.25,
      R * 0.1,
      cx,
      cy,
      R,
    );
    sphereGrad.addColorStop(0, '#14305c');
    sphereGrad.addColorStop(0.65, '#0b1a38');
    sphereGrad.addColorStop(1, '#040a1a');
    ctx.fillStyle = sphereGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    // Clip to Earth disk for graticule & continents
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();

    // Graticule
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.13)';
    ctx.lineWidth = 0.8;
    for (let lat = -60; lat <= 60; lat += 30) {
      ctx.beginPath();
      let started = false;
      for (let lon = -180; lon <= 180; lon += 5) {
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
      for (let lat = -85; lat <= 85; lat += 5) {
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
    ctx.fillStyle = '#18335c';
    ctx.strokeStyle = '#38bdf866';
    ctx.lineWidth = 1;
    for (const poly of WORLD_CONTINENTS) {
      ctx.beginPath();
      let drawn = false;
      for (const [lon, lat] of poly) {
        const p = project3D(lon, lat, R, rotation.lon, rotation.lat, cx, cy);
        if (p.z > -0.08) {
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

    // Solar Terminator Shading Overlay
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
        R * 0.1,
        sunProj.sx,
        sunProj.sy,
        R * 1.65,
      );
      sunGrad.addColorStop(0, 'rgba(251, 191, 36, 0.14)');
      sunGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
      sunGrad.addColorStop(1, 'rgba(2, 6, 18, 0.68)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    }

    // Observer Ground Station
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
      if (op.visible) {
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(op.sx, op.sy, 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#fda4af';
        ctx.beginPath();
        ctx.arc(op.sx, op.sy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    // Rim outline
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();

    // 3D Elevated Orbital Track for selected satellite
    if (groundTrack.length > 1) {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      let started = false;
      for (const pt of groundTrack) {
        const altScale = 1 + Math.min(0.45, pt.altitudeKm / 6378.137 + 0.04);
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
    }

    // 3D Elevated Satellites
    const clickable: Array<{ noradId: number; x: number; y: number }> = [];
    for (const sat of satellites) {
      const altScale =
        1 + Math.min(0.45, sat.geodetic.altitudeKm / 6378.137 + 0.04);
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
      if (!p.visible && distFromCenter < R) continue; // Occluded behind Earth

      const isSelected = sat.noradId === selectedNoradId;
      const color = categoryColor(sat.category);
      clickable.push({ noradId: sat.noradId, x: p.sx, y: p.sy });

      if (isSelected) {
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, 10, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, isSelected ? 4.8 : 3.4, 0, Math.PI * 2);
      ctx.fill();

      if (
        isSelected ||
        sat.noradId === 25544 ||
        sat.noradId === 48274 ||
        sat.noradId === 20580
      ) {
        ctx.fillStyle = isSelected ? '#ffffff' : '#cbd5e1';
        ctx.font = `${isSelected ? 'bold 11px' : '10px'} ui-monospace, monospace`;
        ctx.fillText(sat.name, p.sx + 9, p.sy + 3);
      }
    }
    projectedSatsRef.current = clickable;
  }, [satellites, selectedNoradId, groundTrack, solarSubpoint, observer, rotation]);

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
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setRotation({
      lon: dragRef.current.startLon - dx * 0.4,
      lat: Math.max(-80, Math.min(80, dragRef.current.startLat + dy * 0.35)),
    });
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
    const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;

    let best: { noradId: number; dist: number } | null = null;
    for (const s of projectedSatsRef.current) {
      const d = Math.hypot(s.x - cx, s.y - cy);
      if (d < 16 && (!best || d < best.dist)) {
        best = { noradId: s.noradId, dist: d };
      }
    }
    if (best) onSelectSatellite(best.noradId);
  };

  return (
    <div className="relative overflow-hidden rounded-xl border border-cyan-500/20 bg-[#040711] shadow-2xl">
      <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={centerOnSelected}
          className="rounded-lg border border-cyan-400/30 bg-[#0b152c]/90 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:border-cyan-400 hover:bg-cyan-500/20"
        >
          Lock Selected Orbit
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={1000}
        height={500}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          dragRef.current.dragging = false;
        }}
        className="h-auto w-full cursor-grab active:cursor-grabbing"
      />
      <div className="flex items-center justify-between border-t border-cyan-500/15 bg-[#081022]/95 px-4 py-2 text-[11px] text-slate-400">
        <span>Drag globe to inspect 3D orbital inclination & altitude shell</span>
        <span className="font-mono-tabular">
          Center: {rotation.lat.toFixed(1)}°N, {rotation.lon.toFixed(1)}°E
        </span>
      </div>
    </div>
  );
}
