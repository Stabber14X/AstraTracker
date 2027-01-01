'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  Activity,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Command,
  Compass,
  Copy,
  Download,
  Globe,
  Layers,
  Map as MapIcon,
  Moon,
  Orbit,
  Plus,
  Radar,
  RefreshCw,
  Search,
  Sun,
  Terminal,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { API_BASE, WS_BASE, astraApi } from '@/lib/api';
import type {
  ConjunctionReport,
  DiagnosticsOverview,
  NeoFeedReport,
  ObserverStation,
  OrbitalSnapshot,
  PredictedPass,
  SatelliteDetailResponse,
  SpaceWeatherReport,
} from '@/types/astratracker';
import { ArchitectureInspector } from './ArchitectureInspector';
import { CommandPalette } from './CommandPalette';
import { ConjunctionPanel } from './ConjunctionPanel';
import { NasaNeoPanel } from './NasaNeoPanel';
import { OrbitalGlobe3D } from './OrbitalGlobe3D';
import { OrbitalMap2D, categoryColor } from './OrbitalMap2D';
import { SkyplotRadar } from './SkyplotRadar';
import { SpaceWeatherPanel } from './SpaceWeatherPanel';

type TabKey = 'orbital' | 'ssa' | 'neo' | 'weather' | 'architecture';

function formatCountdown(iso: string, nowMs: number): string {
  const diffSec = Math.round((new Date(iso).getTime() - nowMs) / 1000);
  if (diffSec <= 0) return 'ACTIVE';
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  if (hrs > 0) return `T-${hrs}h ${String(mins).padStart(2, '0')}m`;
  const secs = diffSec % 60;
  return `T-${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function AstraTrackerApp() {
  const [activeTab, setActiveTab] = useState<TabKey>('orbital');
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [wsConnected, setWsConnected] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showTleDrawer, setShowTleDrawer] = useState(false);
  const [copiedTle, setCopiedTle] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Orbital live state
  const [snapshot, setSnapshot] = useState<OrbitalSnapshot | null>(null);
  const [category, setCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [customNoradInput, setCustomNoradInput] = useState('');
  const [selectedNoradId, setSelectedNoradId] = useState<number>(25544);
  const [detail, setDetail] = useState<SatelliteDetailResponse | null>(null);
  const [passes, setPasses] = useState<PredictedPass[]>([]);
  const [loadingPasses, setLoadingPasses] = useState(false);
  const [syncingTles, setSyncingTles] = useState(false);

  // Observers
  const [observers, setObservers] = useState<ObserverStation[]>([]);
  const [selectedObserverId, setSelectedObserverId] = useState<string>('dsn-goldstone');
  const [showAddObserver, setShowAddObserver] = useState(false);
  const [newObsName, setNewObsName] = useState('');
  const [newObsLat, setNewObsLat] = useState('33.6844');
  const [newObsLon, setNewObsLon] = useState('73.0479');

  // SSA, NASA, Diagnostics
  const [conjunctionReport, setConjunctionReport] =
    useState<ConjunctionReport | null>(null);
  const [conjunctionHistory, setConjunctionHistory] = useState<any[]>([]);
  const [neoReport, setNeoReport] = useState<NeoFeedReport | null>(null);
  const [loadingNeo, setLoadingNeo] = useState(false);
  const [weatherReport, setWeatherReport] = useState<SpaceWeatherReport | null>(
    null,
  );
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsOverview | null>(
    null,
  );
  const [liveBrokerFeed, setLiveBrokerFeed] = useState<
    DiagnosticsOverview['recentBrokerMessages']
  >([]);
  const [liveTraces, setLiveTraces] = useState<
    DiagnosticsOverview['recentPipelineTraces']
  >([]);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // 1Hz Live Mission Clock
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Global Keyboard Shortcuts (Cmd/Ctrl+K, 1-5 tabs, V view toggle, / search)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }
      if (commandOpen) return;
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput) return;

      if (e.key === '1') setActiveTab('orbital');
      else if (e.key === '2') setActiveTab('ssa');
      else if (e.key === '3') setActiveTab('neo');
      else if (e.key === '4') setActiveTab('weather');
      else if (e.key === '5') setActiveTab('architecture');
      else if (e.key.toLowerCase() === 'v' && activeTab === 'orbital') {
        setViewMode((m) => (m === '2d' ? '3d' : '2d'));
      } else if (e.key === '/' && activeTab === 'orbital') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandOpen, activeTab]);

  const activeObserver = useMemo(
    () =>
      observers.find((o) => o.id === selectedObserverId) ??
      observers[0] ?? {
        id: 'dsn-goldstone',
        name: 'NASA Goldstone DSN',
        latitudeDeg: 35.4267,
        longitudeDeg: -116.89,
        altitudeKm: 1.031,
        description: 'Default DSN Station',
        createdAt: '',
      },
    [observers, selectedObserverId],
  );

  // Initial REST hydration
  useEffect(() => {
    const hydrate = async () => {
      try {
        const [satRes, obsRes, conjRes, diagRes] = await Promise.all([
          astraApi.getSatellites(),
          astraApi.getObservers(),
          astraApi.getConjunctions(),
          astraApi.getDiagnosticsOverview(),
        ]);
        setSnapshot(satRes.data);
        setObservers(obsRes.data);
        if (obsRes.data.length > 0) {
          setSelectedObserverId(obsRes.data[0].id);
        }
        setConjunctionReport(conjRes.data.report);
        setConjunctionHistory(conjRes.data.history);
        setDiagnostics(diagRes.data);
        setLiveBrokerFeed(diagRes.data.recentBrokerMessages);
        setLiveTraces(diagRes.data.recentPipelineTraces);
      } catch (err) {
        setStatusBanner(
          `Backend connection pending (${API_BASE}): ${
            err instanceof Error ? err.message : 'unreachable'
          }`,
        );
      }
    };
    hydrate();
  }, []);

  // Socket.IO Real-Time Telemetry Stream
  useEffect(() => {
    const socket: Socket = io(`${WS_BASE}/telemetry`, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
    });

    socket.on('connect', () => {
      setWsConnected(true);
      setStatusBanner(null);
    });
    socket.on('disconnect', () => setWsConnected(false));

    socket.on('orbital:snapshot', (incoming: OrbitalSnapshot) => {
      setSnapshot(incoming);
    });

    socket.on('diagnostics:broker_message', (msg: any) => {
      setLiveBrokerFeed((prev) => [msg, ...prev].slice(0, 35));
    });

    socket.on('diagnostics:pipeline_trace', (trace: any) => {
      setLiveTraces((prev) => [trace, ...prev].slice(0, 30));
    });

    socket.on('ssa:conjunction_alert', (alert: any) => {
      setConjunctionHistory((prev) => [alert, ...prev].slice(0, 30));
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Fetch detailed ephemeris + ground track + look-angles whenever selected satellite or observer changes
  const fetchSelectedDetail = useCallback(async () => {
    try {
      const res = await astraApi.getSatelliteDetail(selectedNoradId, {
        lat: activeObserver.latitudeDeg,
        lon: activeObserver.longitudeDeg,
        altKm: activeObserver.altitudeKm,
        name: activeObserver.name,
      });
      setDetail(res.data);
    } catch (err) {
      setStatusBanner(
        err instanceof Error ? err.message : 'Failed to load satellite detail',
      );
    }
  }, [selectedNoradId, activeObserver]);

  useEffect(() => {
    fetchSelectedDetail();
    const timer = setInterval(fetchSelectedDetail, 5000);
    return () => clearInterval(timer);
  }, [fetchSelectedDetail]);

  // Fetch upcoming passes when satellite or observer changes
  useEffect(() => {
    let active = true;
    const loadPasses = async () => {
      setLoadingPasses(true);
      try {
        const res = await astraApi.predictPasses(selectedNoradId, {
          lat: activeObserver.latitudeDeg,
          lon: activeObserver.longitudeDeg,
          altKm: activeObserver.altitudeKm,
          hours: 24,
          minElevationDeg: 10,
        });
        if (active) setPasses(res.data.passes);
      } catch {
        if (active) setPasses([]);
      } finally {
        if (active) setLoadingPasses(false);
      }
    };
    loadPasses();
    return () => {
      active = false;
    };
  }, [selectedNoradId, activeObserver]);

  // Lazy load NASA NeoWs, DONKI, Diagnostics when switching tabs
  const loadNeo = useCallback(async () => {
    setLoadingNeo(true);
    try {
      const res = await astraApi.getNeoFeed(5);
      setNeoReport(res.data);
    } finally {
      setLoadingNeo(false);
    }
  }, []);

  const loadWeather = useCallback(async () => {
    setLoadingWeather(true);
    try {
      const res = await astraApi.getSpaceWeather(14);
      setWeatherReport(res.data);
    } finally {
      setLoadingWeather(false);
    }
  }, []);

  const loadDiagnostics = useCallback(async () => {
    try {
      const res = await astraApi.getDiagnosticsOverview();
      setDiagnostics(res.data);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'neo' && !neoReport) loadNeo();
    if (activeTab === 'weather' && !weatherReport) loadWeather();
    if (activeTab === 'architecture') loadDiagnostics();
  }, [
    activeTab,
    neoReport,
    weatherReport,
    loadNeo,
    loadWeather,
    loadDiagnostics,
  ]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: snapshot?.satellites.length ?? 0,
      stations: 0,
      science: 0,
      weather: 0,
      gnss: 0,
      comms: 0,
    };
    for (const s of snapshot?.satellites ?? []) {
      if (counts[s.category] !== undefined) counts[s.category] += 1;
    }
    return counts;
  }, [snapshot]);

  const filteredSatellites = useMemo(() => {
    const all = snapshot?.satellites ?? [];
    return all.filter((s) => {
      if (category !== 'all' && s.category !== category) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (
          !s.name.toLowerCase().includes(q) &&
          !String(s.noradId).includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [snapshot, category, search]);

  const handleNoradLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = Number.parseInt(customNoradInput.trim(), 10);
    if (!Number.isFinite(id) || id <= 0) return;
    setSelectedNoradId(id);
    setCustomNoradInput('');
  };

  const handleSyncTles = useCallback(async () => {
    setSyncingTles(true);
    try {
      const res = await astraApi.syncTles();
      setStatusBanner(
        `Synced ${res.data.count} NORAD TLEs (liveCelesTrak=${res.data.liveSourceUsed})`,
      );
      setTimeout(() => setStatusBanner(null), 4000);
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'TLE sync failed');
    } finally {
      setSyncingTles(false);
    }
  }, []);

  const handleCreateObserver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newObsName.trim()) return;
    try {
      const res = await astraApi.createObserver({
        name: newObsName.trim(),
        latitudeDeg: Number(newObsLat),
        longitudeDeg: Number(newObsLon),
        altitudeKm: 0.2,
        description: 'Custom user tracking station',
      });
      setObservers((prev) => [...prev, res.data]);
      setSelectedObserverId(res.data.id);
      setShowAddObserver(false);
      setNewObsName('');
    } catch (err) {
      setStatusBanner(
        err instanceof Error ? err.message : 'Failed to create observer',
      );
    }
  };

  const handleCopyTle = () => {
    if (!detail?.tle) return;
    const raw = `${detail.ephemeris.name}\n${detail.tle.line1}\n${detail.tle.line2}`;
    navigator.clipboard?.writeText(raw);
    setCopiedTle(true);
    setTimeout(() => setCopiedTle(false), 1800);
  };

  const liveSelectedSat =
    snapshot?.satellites.find((s) => s.noradId === selectedNoradId) ??
    detail?.ephemeris ??
    null;

  // Cross-validation delta between our SGP4 propagation and WhereTheISSAt live API
  const issDeltaKm = useMemo(() => {
    if (
      !liveSelectedSat ||
      liveSelectedSat.noradId !== 25544 ||
      !detail?.issCrossValidation
    ) {
      return null;
    }
    const v = detail.issCrossValidation;
    const dLat = (liveSelectedSat.geodetic.latitudeDeg - v.latitudeDeg) * 111.32;
    const dLon =
      (liveSelectedSat.geodetic.longitudeDeg - v.longitudeDeg) *
      111.32 *
      Math.cos((v.latitudeDeg * Math.PI) / 180);
    const dAlt = liveSelectedSat.geodetic.altitudeKm - v.altitudeKm;
    return Math.sqrt(dLat * dLat + dLon * dLon + dAlt * dAlt);
  }, [liveSelectedSat, detail]);

  const utcTimeStr = useMemo(() => {
    return new Date(nowMs).toISOString().slice(11, 19);
  }, [nowMs]);

  const stateAgeSec = useMemo(() => {
    if (!snapshot?.timestamp) return null;
    return Math.max(
      0,
      Math.round((nowMs - new Date(snapshot.timestamp).getTime()) / 1000),
    );
  }, [snapshot?.timestamp, nowMs]);

  const flaggedConjunctionCount =
    conjunctionReport?.flaggedConjunctions.length ?? 0;

  return (
    <div className="hud-void-bg min-h-screen text-[#eef4fc]">
      {/* Global Command Palette (Cmd/Ctrl + K) */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        satellites={snapshot?.satellites ?? []}
        observers={observers}
        viewMode={viewMode}
        onSelectTab={setActiveTab}
        onSelectSatellite={setSelectedNoradId}
        onSelectObserver={setSelectedObserverId}
        onToggleViewMode={setViewMode}
        onSyncTles={handleSyncTles}
        exportCsvUrl={`${API_BASE}/api/v1/orbital/export/csv?category=${category}`}
        exportTleUrl={`${API_BASE}/api/v1/orbital/export/tle`}
      />

      {/* Mission Control Top Command Bar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#060911]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          {/* Brand Emblem */}
          <div className="flex items-center gap-3">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-sky-400/30 bg-gradient-to-br from-sky-500/20 via-sky-500/10 to-indigo-500/15 shadow-inner">
              <svg
                viewBox="0 0 28 28"
                className="h-5 w-5 text-sky-400"
                fill="none"
                aria-hidden="true"
              >
                <circle cx="14" cy="14" r="4.5" stroke="currentColor" strokeWidth="1.5" />
                <ellipse
                  cx="14"
                  cy="14"
                  rx="11.5"
                  ry="4.8"
                  transform="rotate(-28 14 14)"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeOpacity="0.85"
                />
                <circle cx="22.8" cy="9.4" r="2" fill="#38bdf8" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-sm font-bold tracking-tight text-white">
                  AstraTracker
                </h1>
                <span className="rounded border border-sky-400/30 bg-sky-500/10 px-1.5 py-0.5 font-mono-tabular text-[9px] font-semibold tracking-wider text-sky-300">
                  SDA OPS
                </span>
              </div>
              <p className="text-[10px] tracking-wide text-slate-500">
                SGP4 Orbital Mechanics · NASA Open APIs · AMQP Telemetry
              </p>
            </div>
          </div>

          {/* Primary Mission Module Tabs */}
          <nav
            aria-label="Mission Modules"
            className="flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.07] bg-[#0a0f1c] p-1"
          >
            {(
              [
                ['orbital', 'Orbital Tracker', Globe, '1', snapshot?.totalTracked],
                [
                  'ssa',
                  'Conjunctions',
                  Radar,
                  '2',
                  flaggedConjunctionCount > 0 ? flaggedConjunctionCount : undefined,
                ],
                [
                  'neo',
                  'Asteroids',
                  Orbit,
                  '3',
                  neoReport?.potentiallyHazardousCount
                    ? `${neoReport.potentiallyHazardousCount} PHA`
                    : undefined,
                ],
                [
                  'weather',
                  'Space Weather',
                  Sun,
                  '4',
                  weatherReport?.noaaGeomagneticScale,
                ],
                ['architecture', 'Architecture', Layers, '5', undefined],
              ] as const
            ).map(([key, label, Icon, shortcut, badge]) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`group flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-sky-500/15 text-white ring-1 ring-sky-400/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${
                      active
                        ? 'text-sky-400'
                        : 'text-slate-500 group-hover:text-slate-300'
                    }`}
                  />
                  <span>{label}</span>
                  {badge !== undefined && (
                    <span
                      className={`rounded px-1.5 py-0.2 font-mono-tabular text-[9px] font-semibold ${
                        key === 'ssa' && flaggedConjunctionCount > 0
                          ? 'bg-amber-500/20 text-amber-300'
                          : key === 'neo'
                            ? 'bg-rose-500/20 text-rose-300'
                            : active
                              ? 'bg-sky-400/20 text-sky-200'
                              : 'bg-white/[0.06] text-slate-400'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                  <kbd className="hidden rounded bg-white/[0.05] px-1 font-mono-tabular text-[9px] text-slate-500 2xl:inline">
                    {shortcut}
                  </kbd>
                </button>
              );
            })}
          </nav>

          {/* Right Tactical Telemetry Indicators & Command Trigger */}
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-white/[0.09] bg-[#0c1220] px-2.5 py-1.5 text-[11px] text-slate-400 transition hover:border-sky-400/35 hover:text-slate-200"
              title="Open Mission Command Palette (Ctrl+K)"
            >
              <Command className="h-3 w-3 text-sky-400" />
              <span className="hidden sm:inline">Command</span>
              <kbd className="rounded border border-white/[0.1] bg-white/[0.05] px-1.5 font-mono-tabular text-[10px] text-slate-300">
                ⌘K
              </kbd>
            </button>

            {/* UTC Mission Clock + Telemetry Age */}
            <div className="hidden items-center gap-2 rounded-lg border border-white/[0.08] bg-[#0a0f1c] px-2.5 py-1.5 font-mono-tabular text-[11px] lg:flex">
              <Clock className="h-3.5 w-3.5 text-slate-500" />
              <span className="font-semibold text-slate-200">{utcTimeStr}</span>
              <span className="text-[10px] text-slate-500">UTC</span>
              {stateAgeSec !== null && (
                <>
                  <span className="h-3 w-px bg-white/10" />
                  <span
                    className={`text-[10px] ${
                      stateAgeSec > 15 ? 'text-amber-400' : 'text-slate-400'
                    }`}
                    title="Seconds since last SGP4 state vector frame"
                  >
                    Δ{stateAgeSec}s
                  </span>
                </>
              )}
            </div>

            {/* Live Socket Heartbeat Pill */}
            <div
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono-tabular text-[10px] font-semibold tracking-wider ${
                wsConnected
                  ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border border-rose-500/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              <span className="relative flex h-2 w-2">
                {wsConnected && (
                  <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    wsConnected ? 'bg-emerald-400' : 'bg-rose-400'
                  }`}
                />
              </span>
              {wsConnected ? (
                <Wifi className="h-3 w-3" />
              ) : (
                <WifiOff className="h-3 w-3" />
              )}
              <span>{wsConnected ? 'TELEMETRY LIVE' : 'LINK LOST'}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Transient Status Notification */}
      {statusBanner && (
        <div className="mx-auto mt-3 max-w-[1680px] px-4 animate-fade-in">
          <div className="flex items-center justify-between rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-2 text-xs text-sky-200">
            <span className="font-mono-tabular">{statusBanner}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="rounded p-0.5 text-sky-300 transition hover:bg-sky-500/20 hover:text-white"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Mission Workspace */}
      <main className="mx-auto max-w-[1680px] px-4 py-4">
        {activeTab === 'orbital' && (
          <div className="grid gap-4 xl:grid-cols-[310px_1fr]">
            {/* Left Sidebar: Tracked NORAD Space Object Catalog */}
            <aside className="hud-panel flex flex-col rounded-xl p-3.5 xl:sticky xl:top-[68px] xl:h-[calc(100vh-88px)]">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-200">
                    NORAD Catalog
                  </h2>
                  <p className="font-mono-tabular text-[10px] text-slate-500">
                    {filteredSatellites.length} of {snapshot?.totalTracked ?? 0} tracked
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSyncTles}
                  disabled={syncingTles}
                  title="Force Live CelesTrak TLE Sync"
                  className="inline-flex items-center gap-1.5 rounded-md border border-sky-400/30 bg-sky-500/10 px-2.5 py-1 text-[10px] font-semibold text-sky-200 transition hover:bg-sky-500/20 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${syncingTles ? 'animate-spin' : ''}`}
                  />
                  Sync TLE
                </button>
              </div>

              {/* Filter Input */}
              <div className="relative mb-2">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="Filter name or NORAD ID..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.09] bg-[#060912] py-1.5 pl-8 pr-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400/60 focus:outline-none"
                />
                <kbd className="pointer-events-none absolute right-2 top-1.5 rounded border border-white/[0.08] bg-white/[0.04] px-1.5 font-mono-tabular text-[10px] text-slate-500">
                  /
                </kbd>
              </div>

              {/* Live Arbitrary NORAD Lookup */}
              <form onSubmit={handleNoradLookup} className="mb-3 flex gap-1.5">
                <input
                  type="text"
                  placeholder="Lock any NORAD # (e.g. 20580)"
                  value={customNoradInput}
                  onChange={(e) => setCustomNoradInput(e.target.value)}
                  className="flex-1 rounded-lg border border-white/[0.08] bg-[#060912] px-2.5 py-1 font-mono-tabular text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-sky-400/60 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg border border-white/[0.1] bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-sky-300 transition hover:border-sky-400/40 hover:bg-sky-500/15"
                >
                  Lock
                </button>
              </form>

              {/* Category Filter Chips with Live Counts */}
              <div className="mb-3 flex flex-wrap gap-1">
                {(['all', 'stations', 'science', 'weather', 'gnss', 'comms'] as const).map(
                  (c) => {
                    const active = category === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCategory(c)}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-medium capitalize transition ${
                          active
                            ? 'bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/40'
                            : 'bg-[#070b13] text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
                        }`}
                      >
                        {c !== 'all' && (
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: categoryColor(c) }}
                          />
                        )}
                        <span>{c}</span>
                        <span className="font-mono-tabular text-[9px] opacity-65">
                          {categoryCounts[c]}
                        </span>
                      </button>
                    );
                  },
                )}
              </div>

              {/* Tracked Satellite List */}
              <div className="min-h-[260px] flex-1 space-y-1.5 overflow-y-auto pr-1">
                {filteredSatellites.map((sat) => {
                  const selected = sat.noradId === selectedNoradId;
                  const accent = categoryColor(sat.category);
                  const isSunlit = sat.illumination === 'SUNLIT';
                  return (
                    <button
                      key={sat.noradId}
                      type="button"
                      onClick={() => setSelectedNoradId(sat.noradId)}
                      className={`group relative w-full overflow-hidden rounded-lg border px-2.5 py-2 text-left transition ${
                        selected
                          ? 'border-sky-400/50 bg-sky-500/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                          : 'border-white/[0.06] bg-[#070b13]/85 hover:border-white/[0.14] hover:bg-[#0d1424]'
                      }`}
                    >
                      {/* Left Semantic Accent Strip */}
                      <span
                        className="absolute bottom-0 left-0 top-0 w-0.5 transition-opacity"
                        style={{
                          backgroundColor: accent,
                          opacity: selected ? 1 : 0.35,
                        }}
                      />
                      <div className="flex items-center justify-between gap-2 pl-1">
                        <span className="truncate text-xs font-semibold text-slate-100">
                          {sat.name}
                        </span>
                        <span className="shrink-0 font-mono-tabular text-[10px] text-slate-500">
                          #{sat.noradId}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between pl-1 font-mono-tabular text-[10px]">
                        <div className="flex items-center gap-1.5 text-slate-400">
                          <span className="rounded bg-white/[0.06] px-1 py-0.2 text-[9px] text-slate-300">
                            {sat.elements.orbitRegime}
                          </span>
                          <span>{sat.geodetic.altitudeKm.toFixed(0)} km</span>
                          <span className="text-slate-600">·</span>
                          <span>{sat.speedKmS.toFixed(1)} km/s</span>
                        </div>
                        <span
                          className={`inline-flex items-center gap-0.5 text-[9px] font-medium ${
                            isSunlit ? 'text-amber-300' : 'text-slate-500'
                          }`}
                          title={sat.illumination}
                        >
                          {isSunlit ? (
                            <Sun className="h-2.5 w-2.5" />
                          ) : (
                            <Moon className="h-2.5 w-2.5" />
                          )}
                          {isSunlit ? 'SUN' : 'ECL'}
                        </span>
                      </div>
                    </button>
                  );
                })}
                {filteredSatellites.length === 0 && (
                  <div className="rounded-lg border border-dashed border-white/[0.1] py-8 text-center text-xs text-slate-500">
                    No matching spacecraft in catalog.
                  </div>
                )}
              </div>

              {/* Scientific Export Bar */}
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/[0.07] pt-3">
                <a
                  href={`${API_BASE}/api/v1/orbital/export/csv?category=${category}`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.09] bg-[#070b13] py-1.5 text-[11px] font-medium text-slate-300 transition hover:border-sky-400/40 hover:text-sky-200"
                >
                  <Download className="h-3.5 w-3.5 text-sky-400" />
                  Export CSV
                </a>
                <a
                  href={`${API_BASE}/api/v1/orbital/export/tle`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.09] bg-[#070b13] py-1.5 text-[11px] font-medium text-slate-300 transition hover:border-sky-400/40 hover:text-sky-200"
                >
                  <Download className="h-3.5 w-3.5 text-sky-400" />
                  Export TLE
                </a>
              </div>
            </aside>

            {/* Right Primary Observatory Viewport & Telemetry Deck */}
            <div className="min-w-0 space-y-4">
              {/* Projection & Ground Station Control Strip */}
              <div className="hud-panel flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-2.5">
                <div className="flex items-center gap-1 rounded-lg border border-white/[0.07] bg-[#070b13] p-1">
                  <button
                    type="button"
                    onClick={() => setViewMode('2d')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
                      viewMode === '2d'
                        ? 'bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <MapIcon className="h-3.5 w-3.5" />
                    2D Ground Track
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('3d')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
                      viewMode === '3d'
                        ? 'bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    3D Orbital Globe
                  </button>
                  <span className="hidden px-2 font-mono-tabular text-[10px] text-slate-500 sm:inline">
                    Press <kbd className="rounded bg-white/[0.06] px-1 text-slate-300">V</kbd>
                  </span>
                </div>

                {/* Ground Station Selector */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Compass className="h-3.5 w-3.5 text-rose-400" />
                    <span className="hidden sm:inline">Observer:</span>
                  </div>
                  <select
                    value={selectedObserverId}
                    onChange={(e) => setSelectedObserverId(e.target.value)}
                    className="rounded-lg border border-white/[0.1] bg-[#070b13] px-2.5 py-1.5 font-mono-tabular text-[11px] text-slate-100 focus:border-sky-400/60 focus:outline-none"
                  >
                    {observers.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({o.latitudeDeg.toFixed(1)}°,{' '}
                        {o.longitudeDeg.toFixed(1)}°)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowAddObserver((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                      showAddObserver
                        ? 'border-rose-400/50 bg-rose-500/20 text-rose-100'
                        : 'border-rose-500/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Station
                  </button>
                </div>
              </div>

              {/* Inline Add Ground Station Drawer */}
              {showAddObserver && (
                <form
                  onSubmit={handleCreateObserver}
                  className="hud-panel grid gap-3 rounded-xl border-rose-500/30 p-3.5 animate-fade-in sm:grid-cols-4"
                >
                  <input
                    type="text"
                    required
                    placeholder="Station Name (e.g. Islamabad Ground)"
                    value={newObsName}
                    onChange={(e) => setNewObsName(e.target.value)}
                    className="rounded-lg border border-white/[0.1] bg-[#060912] px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
                  />
                  <input
                    type="number"
                    step="0.0001"
                    required
                    placeholder="Latitude (-90..90)"
                    value={newObsLat}
                    onChange={(e) => setNewObsLat(e.target.value)}
                    className="rounded-lg border border-white/[0.1] bg-[#060912] px-3 py-1.5 font-mono-tabular text-xs text-white"
                  />
                  <input
                    type="number"
                    step="0.0001"
                    required
                    placeholder="Longitude (-180..180)"
                    value={newObsLon}
                    onChange={(e) => setNewObsLon(e.target.value)}
                    className="rounded-lg border border-white/[0.1] bg-[#060912] px-3 py-1.5 font-mono-tabular text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-400"
                  >
                    Persist to SQLite
                  </button>
                </form>
              )}

              {/* Hero Spatial Viewport (2D Ground Track / 3D Globe) */}
              {viewMode === '2d' ? (
                <OrbitalMap2D
                  satellites={filteredSatellites}
                  selectedNoradId={selectedNoradId}
                  onSelectSatellite={setSelectedNoradId}
                  groundTrack={detail?.groundTrack ?? []}
                  solarSubpoint={snapshot?.solarSubpoint}
                  observer={activeObserver}
                />
              ) : (
                <OrbitalGlobe3D
                  satellites={filteredSatellites}
                  selectedNoradId={selectedNoradId}
                  onSelectSatellite={setSelectedNoradId}
                  groundTrack={detail?.groundTrack ?? []}
                  solarSubpoint={snapshot?.solarSubpoint}
                  observer={activeObserver}
                />
              )}

              {/* Scientific Ephemeris Deck + Skyplot Radar */}
              {liveSelectedSat && (
                <div className="grid gap-4 lg:grid-cols-2">
                  {/* Live Ephemeris & Classical Keplerian Orbital Elements */}
                  <div className="hud-panel flex flex-col justify-between rounded-xl p-4">
                    <div>
                      <div className="mb-3 flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{
                                backgroundColor: categoryColor(
                                  liveSelectedSat.category,
                                ),
                              }}
                            />
                            <h3 className="font-display text-base font-bold text-white">
                              {liveSelectedSat.name}
                            </h3>
                            <span className="rounded border border-sky-400/30 bg-sky-500/10 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-sky-300">
                              NORAD #{liveSelectedSat.noradId}
                            </span>
                          </div>
                          <p className="mt-0.5 font-mono-tabular text-[10px] text-slate-400">
                            {liveSelectedSat.elements.orbitRegime} REGIME · SOURCE:{' '}
                            {liveSelectedSat.source} · EPOCH AGE{' '}
                            {liveSelectedSat.elements.epochAgeDays.toFixed(1)}d
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-tabular text-[10px] font-semibold ${
                            liveSelectedSat.illumination === 'SUNLIT'
                              ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30'
                              : 'bg-white/[0.05] text-slate-400 ring-1 ring-white/[0.1]'
                          }`}
                        >
                          {liveSelectedSat.illumination === 'SUNLIT' ? (
                            <Sun className="h-3 w-3" />
                          ) : (
                            <Moon className="h-3 w-3" />
                          )}
                          {liveSelectedSat.illumination}
                        </span>
                      </div>

                      {/* Primary State Vector KPI Tiles */}
                      <div className="grid grid-cols-2 gap-2 font-mono-tabular sm:grid-cols-4">
                        <div className="hud-inset rounded-lg border-t-2 border-t-sky-400/60 p-2.5">
                          <div className="text-[9px] uppercase tracking-wider text-slate-500">
                            LATITUDE
                          </div>
                          <div className="mt-0.5 text-sm font-bold text-sky-300">
                            {liveSelectedSat.geodetic.latitudeDeg.toFixed(3)}°
                          </div>
                        </div>
                        <div className="hud-inset rounded-lg border-t-2 border-t-sky-400/60 p-2.5">
                          <div className="text-[9px] uppercase tracking-wider text-slate-500">
                            LONGITUDE
                          </div>
                          <div className="mt-0.5 text-sm font-bold text-sky-300">
                            {liveSelectedSat.geodetic.longitudeDeg.toFixed(3)}°
                          </div>
                        </div>
                        <div className="hud-inset rounded-lg border-t-2 border-t-emerald-400/60 p-2.5">
                          <div className="text-[9px] uppercase tracking-wider text-slate-500">
                            ALTITUDE
                          </div>
                          <div className="mt-0.5 text-sm font-bold text-emerald-300">
                            {liveSelectedSat.geodetic.altitudeKm.toFixed(1)}{' '}
                            <span className="text-[10px] font-normal text-slate-400">
                              km
                            </span>
                          </div>
                        </div>
                        <div className="hud-inset rounded-lg border-t-2 border-t-amber-400/60 p-2.5">
                          <div className="text-[9px] uppercase tracking-wider text-slate-500">
                            VELOCITY
                          </div>
                          <div className="mt-0.5 text-sm font-bold text-amber-300">
                            {liveSelectedSat.speedKmS.toFixed(3)}{' '}
                            <span className="text-[10px] font-normal text-slate-400">
                              km/s
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Orbital Altitude Profile Strip (Perigee ↔ Current ↔ Apogee) */}
                      {(() => {
                        const per = liveSelectedSat.elements.perigeeKm;
                        const apo = liveSelectedSat.elements.apogeeKm;
                        const cur = liveSelectedSat.geodetic.altitudeKm;
                        const span = Math.max(1, apo - per);
                        const pct = Math.min(100, Math.max(0, ((cur - per) / span) * 100));
                        return (
                          <div className="mt-3 rounded-lg hud-inset px-3 py-2 font-mono-tabular">
                            <div className="mb-1 flex items-center justify-between text-[10px]">
                              <span className="text-slate-500">
                                PERIGEE{' '}
                                <span className="text-slate-300">
                                  {per.toFixed(0)} km
                                </span>
                              </span>
                              <span className="text-emerald-300">
                                ALT {cur.toFixed(1)} km
                              </span>
                              <span className="text-slate-500">
                                APOGEE{' '}
                                <span className="text-slate-300">
                                  {apo.toFixed(0)} km
                                </span>
                              </span>
                            </div>
                            <div className="relative h-1.5 w-full rounded-full bg-white/[0.06]">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-sky-500/70 to-emerald-400/80"
                                style={{ width: `${Math.max(4, pct)}%` }}
                              />
                              <span
                                className="absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border border-white bg-emerald-400 shadow"
                                style={{ left: `calc(${pct}% - 5px)` }}
                              />
                            </div>
                          </div>
                        );
                      })()}

                      {/* Classical Keplerian Elements Matrix */}
                      <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-1.5 border-t border-white/[0.07] pt-3 font-mono-tabular text-[11px]">
                        <div className="flex justify-between">
                          <span className="text-slate-500">Inclination</span>
                          <span className="text-slate-200">
                            {liveSelectedSat.elements.inclinationDeg}°
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Eccentricity</span>
                          <span className="text-slate-200">
                            {liveSelectedSat.elements.eccentricity}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Orbital Period</span>
                          <span className="text-slate-200">
                            {liveSelectedSat.elements.orbitalPeriodMin} min
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Mean Motion</span>
                          <span className="text-slate-200">
                            {liveSelectedSat.elements.meanMotionRevPerDay} rev/d
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">RAAN / ArgP</span>
                          <span className="text-slate-200">
                            {liveSelectedSat.elements.raanDeg.toFixed(1)}° /{' '}
                            {liveSelectedSat.elements.argPerigeeDeg.toFixed(1)}°
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Footprint R</span>
                          <span className="text-slate-200">
                            {liveSelectedSat.footprintRadiusKm.toLocaleString()} km
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">ECI Pos (km)</span>
                          <span className="text-slate-300">
                            {liveSelectedSat.eciPositionKm.x.toFixed(0)},{' '}
                            {liveSelectedSat.eciPositionKm.y.toFixed(0)},{' '}
                            {liveSelectedSat.eciPositionKm.z.toFixed(0)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">BSTAR Drag</span>
                          <span className="text-slate-300">
                            {liveSelectedSat.elements.bstarDrag}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Callouts: ISS Cross-Validation + Raw NORAD TLE Toggle */}
                    <div className="mt-3 space-y-2">
                      {detail?.issCrossValidation && issDeltaKm !== null && (
                        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.08] p-2.5 text-[11px]">
                          <div className="flex items-center justify-between font-semibold text-emerald-300">
                            <span className="flex items-center gap-1.5">
                              <Activity className="h-3.5 w-3.5" />
                              Independent ISS Cross-Validation (wheretheiss.at)
                            </span>
                            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono-tabular text-[10px]">
                              Δ = {issDeltaKm.toFixed(1)} km
                            </span>
                          </div>
                          <div className="mt-1 font-mono-tabular text-[10px] text-emerald-200/80">
                            Live Reference: {detail.issCrossValidation.latitudeDeg}°,{' '}
                            {detail.issCrossValidation.longitudeDeg}° @{' '}
                            {detail.issCrossValidation.altitudeKm} km (
                            {detail.issCrossValidation.velocityKmS} km/s)
                          </div>
                        </div>
                      )}

                      {detail?.tle && (
                        <div className="rounded-lg border border-white/[0.07] bg-[#070b13]">
                          <button
                            type="button"
                            onClick={() => setShowTleDrawer((v) => !v)}
                            className="flex w-full items-center justify-between px-3 py-1.5 text-[10px] font-medium text-slate-400 transition hover:text-slate-200"
                          >
                            <span className="inline-flex items-center gap-1.5 font-mono-tabular uppercase tracking-wider">
                              <Terminal className="h-3 w-3 text-sky-400" />
                              Raw NORAD Two-Line Element (TLE)
                            </span>
                            {showTleDrawer ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {showTleDrawer && (
                            <div className="border-t border-white/[0.06] p-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <pre className="overflow-x-auto font-mono-tabular text-[10px] leading-relaxed text-sky-200/90">
                                  {detail.tle.line1}
                                  {'\n'}
                                  {detail.tle.line2}
                                </pre>
                                <button
                                  type="button"
                                  onClick={handleCopyTle}
                                  className="shrink-0 rounded border border-white/[0.1] bg-white/[0.04] p-1.5 text-slate-300 transition hover:border-sky-400/40 hover:text-white"
                                  title="Copy TLE"
                                >
                                  {copiedTle ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Topocentric Skyplot Radar & RF Doppler */}
                  <SkyplotRadar
                    satelliteName={liveSelectedSat.name}
                    observerName={activeObserver.name}
                    lookAngles={detail?.ephemeris.lookAngles}
                  />
                </div>
              )}

              {/* Predicted Overpasses Table (Blueprint High-Density Style) */}
              <div className="hud-panel overflow-hidden rounded-xl">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3">
                  <div>
                    <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-200">
                      Predicted Ground Overpasses — Next 24 Hours (≥ 10° Max Elev)
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Station:{' '}
                      <span className="text-slate-200">{activeObserver.name}</span> (
                      {activeObserver.latitudeDeg.toFixed(3)}°,{' '}
                      {activeObserver.longitudeDeg.toFixed(3)}°) · Dispatched via AMQP{' '}
                      <code className="font-mono-tabular text-[10px] text-sky-300">
                        jobs.orbital.pass_prediction
                      </code>
                    </p>
                  </div>
                  {loadingPasses && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 px-2.5 py-0.5 font-mono-tabular text-[10px] text-sky-300">
                      <RefreshCw className="h-3 w-3 animate-spin" />
                      Propagating AOS/TCA/LOS...
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.07] bg-[#070b13] text-[10px] uppercase tracking-wider text-slate-400">
                        <th className="px-4 py-2.5">Countdown</th>
                        <th className="px-3 py-2.5">AOS (UTC)</th>
                        <th className="px-3 py-2.5">TCA Peak</th>
                        <th className="px-3 py-2.5">LOS (UTC)</th>
                        <th className="px-3 py-2.5">Duration</th>
                        <th className="px-3 py-2.5">Max Elevation</th>
                        <th className="px-3 py-2.5">Azimuth (AOS→LOS)</th>
                        <th className="px-3 py-2.5">Min Range</th>
                        <th className="px-4 py-2.5 text-right">Visibility</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05] font-mono-tabular text-[11px]">
                      {passes.slice(0, 8).map((p, idx) => {
                        const countdown = formatCountdown(p.aosIso, nowMs);
                        const elevPct = Math.min(100, (p.maxElevationDeg / 90) * 100);
                        return (
                          <tr
                            key={idx}
                            className="transition hover:bg-white/[0.03] odd:bg-white/[0.01]"
                          >
                            <td className="px-4 py-2.5">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  countdown === 'ACTIVE'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-white/[0.05] text-sky-300'
                                }`}
                              >
                                {countdown}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-slate-200">
                              {p.aosIso.slice(5, 19).replace('T', ' ')}Z
                            </td>
                            <td className="px-3 py-2.5 text-sky-300">
                              {p.tcaIso.slice(11, 19)}Z
                            </td>
                            <td className="px-3 py-2.5 text-slate-400">
                              {p.losIso.slice(11, 19)}Z
                            </td>
                            <td className="px-3 py-2.5 text-slate-300">
                              {Math.floor(p.durationSec / 60)}m{' '}
                              {String(p.durationSec % 60).padStart(2, '0')}s
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2">
                                <span className="w-10 font-semibold text-emerald-300">
                                  {p.maxElevationDeg}°
                                </span>
                                <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-white/[0.07] sm:block">
                                  <div
                                    className="h-full rounded-full bg-emerald-400"
                                    style={{ width: `${elevPct}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-slate-300">
                              {p.aosAzimuthDeg}° → {p.losAzimuthDeg}°
                            </td>
                            <td className="px-3 py-2.5 text-slate-300">
                              {p.minSlantRangeKm.toLocaleString()} km
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              {p.opticallyVisible ? (
                                <span className="rounded border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                                  OPTICAL
                                </span>
                              ) : (
                                <span className="rounded border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10px] text-slate-400">
                                  RF ONLY
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {!loadingPasses && passes.length === 0 && (
                        <tr>
                          <td
                            colSpan={9}
                            className="px-4 py-8 text-center font-sans text-xs text-slate-500"
                          >
                            No overpasses above 10° elevation in the next 24 hours for this orbit & observer geometry.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'ssa' && (
          <div className="animate-fade-in">
            <ConjunctionPanel
              report={conjunctionReport}
              history={conjunctionHistory}
              onReportUpdated={(rep) => {
                setConjunctionReport(rep);
                astraApi
                  .getConjunctions()
                  .then((r) => setConjunctionHistory(r.data.history))
                  .catch(() => undefined);
              }}
            />
          </div>
        )}

        {activeTab === 'neo' && (
          <div className="animate-fade-in">
            <NasaNeoPanel
              report={neoReport}
              loading={loadingNeo}
              onRefresh={loadNeo}
            />
          </div>
        )}

        {activeTab === 'weather' && (
          <div className="animate-fade-in">
            <SpaceWeatherPanel
              report={weatherReport}
              loading={loadingWeather}
              onRefresh={loadWeather}
            />
          </div>
        )}

        {activeTab === 'architecture' && (
          <div className="animate-fade-in">
            <ArchitectureInspector
              diagnostics={diagnostics}
              liveBrokerFeed={liveBrokerFeed}
              livePipelineTraces={liveTraces}
              onRefresh={loadDiagnostics}
            />
          </div>
        )}
      </main>
    </div>
  );
}
