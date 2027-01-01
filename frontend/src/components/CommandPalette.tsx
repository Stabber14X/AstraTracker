'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  CornerDownLeft,
  Download,
  Globe,
  Layers,
  Map as MapIcon,
  Orbit,
  Radar,
  RefreshCw,
  Satellite,
  Search,
  Sun,
  X,
} from 'lucide-react';
import type { ObserverStation, SatelliteEphemeris } from '@/types/astratracker';
import { categoryColor } from './OrbitalMap2D';

export type CommandTabKey = 'orbital' | 'ssa' | 'neo' | 'weather' | 'architecture';

interface CommandItem {
  id: string;
  group: 'Navigation' | 'Quick Actions' | 'Tracked Space Objects' | 'Ground Stations';
  title: string;
  subtitle: string;
  badge?: string;
  color?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  satellites: SatelliteEphemeris[];
  observers: ObserverStation[];
  viewMode: '2d' | '3d';
  onSelectTab: (tab: CommandTabKey) => void;
  onSelectSatellite: (noradId: number) => void;
  onSelectObserver: (observerId: string) => void;
  onToggleViewMode: (mode: '2d' | '3d') => void;
  onSyncTles: () => void;
  exportCsvUrl: string;
  exportTleUrl: string;
}

export function CommandPalette({
  open,
  onClose,
  satellites,
  observers,
  viewMode,
  onSelectTab,
  onSelectSatellite,
  onSelectObserver,
  onToggleViewMode,
  onSyncTles,
  exportCsvUrl,
  exportTleUrl,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const navItems: CommandItem[] = [
      {
        id: 'nav-orbital',
        group: 'Navigation',
        title: 'Orbital Tracker',
        subtitle: 'Live SGP4 ground tracks, 3D globe, ephemeris & skyplot',
        badge: '1',
        icon: <Globe className="h-3.5 w-3.5 text-sky-400" />,
        onSelect: () => onSelectTab('orbital'),
      },
      {
        id: 'nav-ssa',
        group: 'Navigation',
        title: 'SSA Conjunction Screening',
        subtitle: '3D ECI pairwise closest approach & collision risk matrix',
        badge: '2',
        icon: <Radar className="h-3.5 w-3.5 text-amber-400" />,
        onSelect: () => onSelectTab('ssa'),
      },
      {
        id: 'nav-neo',
        group: 'Navigation',
        title: 'NASA Near-Earth Asteroids (NeoWs)',
        subtitle: 'Flyby distances, kinetic energy & hazard index matrix',
        badge: '3',
        icon: <Orbit className="h-3.5 w-3.5 text-rose-400" />,
        onSelect: () => onSelectTab('neo'),
      },
      {
        id: 'nav-weather',
        group: 'Navigation',
        title: 'NASA DONKI Space Weather',
        subtitle: 'Solar flares, CMEs, Kp geomagnetic storms & LEO drag',
        badge: '4',
        icon: <Sun className="h-3.5 w-3.5 text-amber-300" />,
        onSelect: () => onSelectTab('weather'),
      },
      {
        id: 'nav-arch',
        group: 'Navigation',
        title: 'NestJS & RabbitMQ Inspector',
        subtitle: 'Live DI scopes, lifecycles, AMQP queues & HTTP traces',
        badge: '5',
        icon: <Layers className="h-3.5 w-3.5 text-violet-400" />,
        onSelect: () => onSelectTab('architecture'),
      },
    ];

    const actions: CommandItem[] = [
      {
        id: 'act-toggle-view',
        group: 'Quick Actions',
        title: viewMode === '2d' ? 'Switch to 3D Orbital Globe' : 'Switch to 2D Ground Track Map',
        subtitle: 'Change primary spatial projection mode',
        badge: 'V',
        icon:
          viewMode === '2d' ? (
            <Globe className="h-3.5 w-3.5 text-sky-400" />
          ) : (
            <MapIcon className="h-3.5 w-3.5 text-sky-400" />
          ),
        onSelect: () => {
          onSelectTab('orbital');
          onToggleViewMode(viewMode === '2d' ? '3d' : '2d');
        },
      },
      {
        id: 'act-sync-tle',
        group: 'Quick Actions',
        title: 'Force CelesTrak TLE Catalog Sync',
        subtitle: 'Refresh live orbital elements from CelesTrak GP feeds',
        icon: <RefreshCw className="h-3.5 w-3.5 text-emerald-400" />,
        onSelect: () => onSyncTles(),
      },
      {
        id: 'act-export-csv',
        group: 'Quick Actions',
        title: 'Export Ephemeris Snapshot (CSV)',
        subtitle: 'Download current orbital catalog state vectors',
        icon: <Download className="h-3.5 w-3.5 text-slate-300" />,
        onSelect: () => {
          window.location.href = exportCsvUrl;
        },
      },
      {
        id: 'act-export-tle',
        group: 'Quick Actions',
        title: 'Export NORAD 2-Line Elements (TLE)',
        subtitle: 'Download raw TLE orbital catalog file',
        icon: <Download className="h-3.5 w-3.5 text-slate-300" />,
        onSelect: () => {
          window.location.href = exportTleUrl;
        },
      },
    ];

    const satItems: CommandItem[] = satellites.map((sat) => ({
      id: `sat-${sat.noradId}`,
      group: 'Tracked Space Objects',
      title: sat.name,
      subtitle: `NORAD #${sat.noradId} · ${sat.elements.orbitRegime} · ${sat.geodetic.altitudeKm.toFixed(0)} km · ${sat.speedKmS.toFixed(2)} km/s`,
      badge: sat.illumination,
      color: categoryColor(sat.category),
      icon: <Satellite className="h-3.5 w-3.5" style={{ color: categoryColor(sat.category) }} />,
      onSelect: () => {
        onSelectTab('orbital');
        onSelectSatellite(sat.noradId);
      },
    }));

    const obsItems: CommandItem[] = observers.map((o) => ({
      id: `obs-${o.id}`,
      group: 'Ground Stations',
      title: o.name,
      subtitle: `${o.latitudeDeg.toFixed(2)}°N, ${o.longitudeDeg.toFixed(2)}°E · Alt ${o.altitudeKm} km`,
      badge: 'STATION',
      icon: <Compass className="h-3.5 w-3.5 text-rose-400" />,
      onSelect: () => {
        onSelectTab('orbital');
        onSelectObserver(o.id);
      },
    }));

    const all = [...navItems, ...actions, ...satItems, ...obsItems];
    const q = query.trim().toLowerCase();
    if (!q) {
      return [...navItems, ...actions, ...satItems.slice(0, 8), ...obsItems.slice(0, 4)];
    }

    return all
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q),
      )
      .slice(0, 20);
  }, [
    query,
    satellites,
    observers,
    viewMode,
    onSelectTab,
    onSelectSatellite,
    onSelectObserver,
    onToggleViewMode,
    onSyncTles,
    exportCsvUrl,
    exportTleUrl,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          items.length ? (prev - 1 + items.length) % items.length : 0,
        );
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].onSelect();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, items, activeIndex, onClose]);

  if (!open) return null;

  // Group items preserving order
  const grouped: Array<{ group: CommandItem['group']; entries: Array<{ item: CommandItem; flatIndex: number }> }> = [];
  items.forEach((item, flatIndex) => {
    let bucket = grouped.find((g) => g.group === item.group);
    if (!bucket) {
      bucket = { group: item.group, entries: [] };
      grouped.push(bucket);
    }
    bucket.entries.push({ item, flatIndex });
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Mission Command Palette"
    >
      <div
        className="hud-panel-elevated w-full max-w-xl overflow-hidden rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-sky-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Lock satellite (ISS, Hubble, NORAD #), switch ground station, or jump to module..."
            className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-white/[0.1] bg-white/[0.04] p-1 text-slate-400 transition hover:text-white"
            aria-label="Close command palette"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[55vh] overflow-y-auto p-2">
          {grouped.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No matching satellites, ground stations, or commands for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            grouped.map((section) => (
              <div key={section.group} className="mb-2 last:mb-0">
                <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                  {section.group}
                </div>
                <div className="space-y-0.5">
                  {section.entries.map(({ item, flatIndex }) => {
                    const active = flatIndex === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(flatIndex)}
                        onClick={() => {
                          item.onSelect();
                          onClose();
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition ${
                          active
                            ? 'bg-sky-500/15 text-white ring-1 ring-sky-400/35'
                            : 'text-slate-300 hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-[#070b13]">
                            {item.icon}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium text-slate-100">
                              {item.title}
                            </div>
                            <div className="truncate font-mono-tabular text-[11px] text-slate-400">
                              {item.subtitle}
                            </div>
                          </div>
                        </div>
                        {item.badge && (
                          <span className="shrink-0 rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono-tabular text-[10px] text-slate-400">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between border-t border-white/[0.07] bg-[#070b13]/90 px-4 py-2 text-[10px] text-slate-500">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-white/[0.1] bg-white/[0.05] px-1 font-mono-tabular text-slate-300">
                ↑↓
              </kbd>
              Navigate
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="inline-flex items-center rounded border border-white/[0.1] bg-white/[0.05] px-1 font-mono-tabular text-slate-300">
                <CornerDownLeft className="h-2.5 w-2.5" />
              </kbd>
              Execute
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-white/[0.1] bg-white/[0.05] px-1 font-mono-tabular text-slate-300">
                ESC
              </kbd>
              Close
            </span>
          </div>
          <span className="font-mono-tabular text-slate-400">
            AstraTracker Command Bus
          </span>
        </div>
      </div>
    </div>
  );
}
