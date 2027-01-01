'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  Activity,
  Compass,
  Download,
  Globe,
  Layers,
  Map as MapIcon,
  Orbit,
  Plus,
  Radar,
  RefreshCw,
  Satellite,
  Search,
  Sun,
  Wifi,
  WifiOff,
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
import { ConjunctionPanel } from './ConjunctionPanel';
import { NasaNeoPanel } from './NasaNeoPanel';
import { OrbitalGlobe3D } from './OrbitalGlobe3D';
import { OrbitalMap2D, categoryColor } from './OrbitalMap2D';
import { SkyplotRadar } from './SkyplotRadar';
import { SpaceWeatherPanel } from './SpaceWeatherPanel';

type TabKey = 'orbital' | 'ssa' | 'neo' | 'weather' | 'architecture';

export function AstraTrackerApp() {
  const [activeTab, setActiveTab] = useState<TabKey>('orbital');
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [wsConnected, setWsConnected] = useState(false);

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

  const handleSyncTles = async () => {
    setSyncingTles(true);
    try {
      const res = await astraApi.syncTles();
      setStatusBanner(
        `Synced ${res.data.count} NORAD TLEs (liveCelesTrak=${res.data.liveSourceUsed})`,
      );
      setTimeout(() => setStatusBanner(null), 4000);
    } catch (err) {
      setStatusBanner(
        err instanceof Error ? err.message : 'TLE sync failed',
      );
    } finally {
      setSyncingTles(false);
    }
  };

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

  return (
    <div className="min-h-screen bg-[#050914] text-slate-100">
      {/* Top Aerospace Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-cyan-500/20 bg-[#060c1a]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600 text-slate-950 shadow-lg shadow-cyan-500/25">
              <Satellite className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white">
                  AstraTracker
                </h1>
                <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-cyan-300 ring-1 ring-cyan-500/30">
                  SDA v1.0
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Real-Time SGP4 Orbital Observatory • NASA APIs • NestJS + RabbitMQ
              </p>
            </div>
          </div>

          {/* Mission Tabs */}
          <nav className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#0a1224] p-1">
            {(
              [
                ['orbital', 'Orbital Tracker', Globe],
                ['ssa', 'Conjunctions (SSA)', Radar],
                ['neo', 'NASA Asteroids', Orbit],
                ['weather', 'Space Weather', Sun],
                ['architecture', 'NestJS & RabbitMQ', Layers],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === key
                    ? 'bg-cyan-500 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </nav>

          {/* Live Status Telemetry Indicators */}
          <div className="flex items-center gap-2.5 text-xs">
            <div
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono-tabular text-[11px] font-medium ${
                wsConnected
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                  : 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30'
              }`}
            >
              {wsConnected ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              {wsConnected ? 'WS LIVE' : 'OFFLINE'}
            </div>
            <div className="hidden rounded-full border border-slate-800 bg-[#0b1326] px-3 py-1 font-mono-tabular text-[11px] text-slate-300 xl:block">
              {snapshot
                ? `${snapshot.totalTracked} Objects • ${snapshot.timestamp.slice(11, 19)} UTC`
                : 'Initializing SGP4...'}
            </div>
          </div>
        </div>
      </header>

      {/* Transient Status Notification */}
      {statusBanner && (
        <div className="mx-auto mt-3 max-w-[1600px] px-4">
          <div className="flex items-center justify-between rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-4 py-2 text-xs text-cyan-200">
            <span>{statusBanner}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="text-cyan-400 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Observatory Workspace */}
      <main className="mx-auto max-w-[1600px] px-4 py-5">
        {activeTab === 'orbital' && (
          <div className="grid gap-5 xl:grid-cols-[320px_1fr]">
            {/* Left Sidebar: Tracked Space Object Catalog */}
            <aside className="flex flex-col rounded-xl border border-cyan-500/20 bg-[#0b1326] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                  NORAD Catalog ({filteredSatellites.length})
                </h2>
                <button
                  type="button"
                  onClick={handleSyncTles}
                  disabled={syncingTles}
                  title="Force Live CelesTrak TLE Sync"
                  className="inline-flex items-center gap-1 rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${syncingTles ? 'animate-spin' : ''}`}
                  />
                  Sync TLE
                </button>
              </div>

              {/* Search */}
              <div className="relative mb-2.5">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Filter name or NORAD ID..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-lg border border-slate-700/80 bg-[#060c1a] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>

              {/* Fetch Arbitrary NORAD ID Live */}
              <form onSubmit={handleNoradLookup} className="mb-3 flex gap-1.5">
                <input
                  type="text"
                  placeholder="Track any NORAD # (e.g. 20580)"
                  value={customNoradInput}
                  onChange={(e) => setCustomNoradInput(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-700/80 bg-[#060c1a] px-2.5 py-1 font-mono-tabular text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-slate-700"
                >
                  Lock
                </button>
              </form>

              {/* Category Pills */}
              <div className="mb-3 flex flex-wrap gap-1">
                {['all', 'stations', 'science', 'weather', 'gnss', 'comms'].map(
                  (c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCategory(c)}
                      className={`rounded-md px-2 py-0.5 text-[10px] font-medium capitalize transition ${
                        category === c
                          ? 'bg-cyan-500 text-slate-950'
                          : 'bg-[#070d1c] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {c}
                    </button>
                  ),
                )}
              </div>

              {/* Satellite List */}
              <div className="max-h-[470px] flex-1 space-y-1.5 overflow-y-auto pr-1">
                {filteredSatellites.map((sat) => {
                  const selected = sat.noradId === selectedNoradId;
                  return (
                    <button
                      key={sat.noradId}
                      type="button"
                      onClick={() => setSelectedNoradId(sat.noradId)}
                      className={`w-full rounded-lg border p-2.5 text-left transition ${
                        selected
                          ? 'border-cyan-400/70 bg-cyan-500/15'
                          : 'border-slate-800/80 bg-[#070d1c] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 truncate">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{
                              backgroundColor: categoryColor(sat.category),
                            }}
                          />
                          <span className="truncate text-xs font-semibold text-slate-100">
                            {sat.name}
                          </span>
                        </div>
                        <span className="font-mono-tabular text-[10px] text-slate-400">
                          #{sat.noradId}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between font-mono-tabular text-[10px] text-slate-400">
                        <span>
                          {sat.elements.orbitRegime} •{' '}
                          {sat.geodetic.altitudeKm.toFixed(0)} km
                        </span>
                        <span
                          className={
                            sat.illumination === 'SUNLIT'
                              ? 'text-amber-300'
                              : 'text-slate-500'
                          }
                        >
                          {sat.illumination}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Scientific Data Exports */}
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-800 pt-3">
                <a
                  href={`${API_BASE}/api/v1/orbital/export/csv?category=${category}`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#070d1c] py-1.5 text-[11px] font-medium text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </a>
                <a
                  href={`${API_BASE}/api/v1/orbital/export/tle`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#070d1c] py-1.5 text-[11px] font-medium text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export TLE
                </a>
              </div>
            </aside>

            {/* Right Main Column: Map/Globe + Scientific Telemetry + Skyplot + Passes */}
            <div className="space-y-5">
              {/* Top Toolbar: 2D/3D Toggle + Ground Station Selector */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0b1326] px-4 py-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('2d')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      viewMode === '2d'
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-[#070d1c] text-slate-300 hover:text-white'
                    }`}
                  >
                    <MapIcon className="h-3.5 w-3.5" />
                    2D Ground Track
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('3d')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      viewMode === '3d'
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-[#070d1c] text-slate-300 hover:text-white'
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    3D Orbital Globe
                  </button>
                </div>

                {/* Observer Station Selector */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Compass className="h-4 w-4 text-rose-400" />
                  <span className="text-slate-400">Ground Station:</span>
                  <select
                    value={selectedObserverId}
                    onChange={(e) => setSelectedObserverId(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-[#060c1a] px-2.5 py-1.5 text-xs text-slate-100"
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
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Station
                  </button>
                </div>
              </div>

              {showAddObserver && (
                <form
                  onSubmit={handleCreateObserver}
                  className="grid gap-3 rounded-xl border border-rose-500/30 bg-[#0b1326] p-4 sm:grid-cols-4"
                >
                  <input
                    type="text"
                    required
                    placeholder="Station Name"
                    value={newObsName}
                    onChange={(e) => setNewObsName(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-[#060c1a] px-3 py-1.5 text-xs text-white"
                  />
                  <input
                    type="number"
                    step="0.0001"
                    required
                    placeholder="Latitude (-90..90)"
                    value={newObsLat}
                    onChange={(e) => setNewObsLat(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-[#060c1a] px-3 py-1.5 font-mono-tabular text-xs text-white"
                  />
                  <input
                    type="number"
                    step="0.0001"
                    required
                    placeholder="Longitude (-180..180)"
                    value={newObsLon}
                    onChange={(e) => setNewObsLon(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-[#060c1a] px-3 py-1.5 font-mono-tabular text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-400"
                  >
                    Save to SQLite
                  </button>
                </form>
              )}

              {/* Primary Orbital Visualization */}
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

              {/* Scientific Ephemeris + Skyplot + Upcoming Passes */}
              {liveSelectedSat && (
                <div className="grid gap-5 lg:grid-cols-2">
                  {/* Live Ephemeris & Keplerian Orbital Elements */}
                  <div className="rounded-xl border border-cyan-500/20 bg-[#0b1326] p-4">
                    <div className="mb-3 flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-white">
                            {liveSelectedSat.name}
                          </h3>
                          <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-cyan-300">
                            NORAD #{liveSelectedSat.noradId}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Regime: {liveSelectedSat.elements.orbitRegime} • Source:{' '}
                          {liveSelectedSat.source}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                          liveSelectedSat.illumination === 'SUNLIT'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {liveSelectedSat.illumination}
                      </span>
                    </div>

                    {/* Primary State Vector Metrics */}
                    <div className="grid grid-cols-2 gap-2.5 font-mono-tabular sm:grid-cols-4">
                      <div className="rounded-lg bg-[#070d1c] p-2.5">
                        <div className="text-[10px] text-slate-500">LATITUDE</div>
                        <div className="text-sm font-bold text-cyan-300">
                          {liveSelectedSat.geodetic.latitudeDeg.toFixed(3)}°
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#070d1c] p-2.5">
                        <div className="text-[10px] text-slate-500">LONGITUDE</div>
                        <div className="text-sm font-bold text-cyan-300">
                          {liveSelectedSat.geodetic.longitudeDeg.toFixed(3)}°
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#070d1c] p-2.5">
                        <div className="text-[10px] text-slate-500">ALTITUDE</div>
                        <div className="text-sm font-bold text-emerald-300">
                          {liveSelectedSat.geodetic.altitudeKm.toFixed(1)} km
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#070d1c] p-2.5">
                        <div className="text-[10px] text-slate-500">VELOCITY</div>
                        <div className="text-sm font-bold text-amber-300">
                          {liveSelectedSat.speedKmS.toFixed(3)} km/s
                        </div>
                      </div>
                    </div>

                    {/* Classical Keplerian Elements */}
                    <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-slate-800 pt-3 font-mono-tabular text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Inclination</span>
                        <span>{liveSelectedSat.elements.inclinationDeg}°</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Eccentricity</span>
                        <span>{liveSelectedSat.elements.eccentricity}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Apogee / Perigee</span>
                        <span>
                          {liveSelectedSat.elements.apogeeKm.toFixed(0)} /{' '}
                          {liveSelectedSat.elements.perigeeKm.toFixed(0)} km
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Orbital Period</span>
                        <span>{liveSelectedSat.elements.orbitalPeriodMin} min</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">RAAN / ArgP</span>
                        <span>
                          {liveSelectedSat.elements.raanDeg.toFixed(1)}° /{' '}
                          {liveSelectedSat.elements.argPerigeeDeg.toFixed(1)}°
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Footprint Radius</span>
                        <span>
                          {liveSelectedSat.footprintRadiusKm.toLocaleString()} km
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">ECI Pos (km)</span>
                        <span className="text-slate-300">
                          {liveSelectedSat.eciPositionKm.x.toFixed(0)},{' '}
                          {liveSelectedSat.eciPositionKm.y.toFixed(0)},{' '}
                          {liveSelectedSat.eciPositionKm.z.toFixed(0)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">BSTAR Drag</span>
                        <span>{liveSelectedSat.elements.bstarDrag}</span>
                      </div>
                    </div>

                    {/* Live ISS Independent Telemetry Cross-Validation */}
                    {detail?.issCrossValidation && issDeltaKm !== null && (
                      <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px]">
                        <div className="flex items-center justify-between font-semibold text-emerald-300">
                          <span className="flex items-center gap-1.5">
                            <Activity className="h-3.5 w-3.5" />
                            Independent Telemetry Verification (wheretheiss.at)
                          </span>
                          <span className="font-mono-tabular">
                            Δ = {issDeltaKm.toFixed(1)} km
                          </span>
                        </div>
                        <div className="mt-1 font-mono-tabular text-[10px] text-emerald-200/80">
                          Live Feed: {detail.issCrossValidation.latitudeDeg}°,{' '}
                          {detail.issCrossValidation.longitudeDeg}° @{' '}
                          {detail.issCrossValidation.altitudeKm} km (
                          {detail.issCrossValidation.velocityKmS} km/s)
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Skyplot Radar + RF Doppler */}
                  <SkyplotRadar
                    satelliteName={liveSelectedSat.name}
                    observerName={activeObserver.name}
                    lookAngles={detail?.ephemeris.lookAngles}
                  />
                </div>
              )}

              {/* Upcoming Visible Passes Table */}
              <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                      Predicted Overpasses — Next 24 Hours (&ge; 10° Elevation)
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Station: {activeObserver.name} ({activeObserver.latitudeDeg.toFixed(3)}°,{' '}
                      {activeObserver.longitudeDeg.toFixed(3)}°) • Job logged via RabbitMQ (<code className="text-cyan-300">jobs.orbital.pass_prediction</code>)
                    </p>
                  </div>
                  {loadingPasses && (
                    <span className="text-xs text-cyan-300">
                      Computing AOS/TCA/LOS...
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
                        <th className="py-2 pr-3">AOS (UTC)</th>
                        <th className="py-2 pr-3">TCA (Peak)</th>
                        <th className="py-2 pr-3">LOS (UTC)</th>
                        <th className="py-2 pr-3">Duration</th>
                        <th className="py-2 pr-3">Max Elev</th>
                        <th className="py-2 pr-3">Azimuth (AOS→LOS)</th>
                        <th className="py-2 pr-3">Min Range</th>
                        <th className="py-2">Optical</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 font-mono-tabular">
                      {passes.slice(0, 8).map((p, idx) => (
                        <tr key={idx} className="hover:bg-slate-800/30">
                          <td className="py-2 pr-3 text-slate-200">
                            {p.aosIso.slice(5, 19).replace('T', ' ')}Z
                          </td>
                          <td className="py-2 pr-3 text-cyan-300">
                            {p.tcaIso.slice(11, 19)}Z
                          </td>
                          <td className="py-2 pr-3 text-slate-400">
                            {p.losIso.slice(11, 19)}Z
                          </td>
                          <td className="py-2 pr-3 text-slate-300">
                            {Math.floor(p.durationSec / 60)}m {p.durationSec % 60}s
                          </td>
                          <td className="py-2 pr-3 font-semibold text-emerald-300">
                            {p.maxElevationDeg}°
                          </td>
                          <td className="py-2 pr-3 text-slate-300">
                            {p.aosAzimuthDeg}° → {p.losAzimuthDeg}°
                          </td>
                          <td className="py-2 pr-3 text-slate-300">
                            {p.minSlantRangeKm.toLocaleString()} km
                          </td>
                          <td className="py-2">
                            {p.opticallyVisible ? (
                              <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                                VISIBLE
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-500">
                                RF Only
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {!loadingPasses && passes.length === 0 && (
                        <tr>
                          <td
                            colSpan={8}
                            className="py-5 text-center text-slate-500"
                          >
                            No passes above 10° elevation in the next 24 hours for this orbit/station geometry.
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
        )}

        {activeTab === 'neo' && (
          <NasaNeoPanel
            report={neoReport}
            loading={loadingNeo}
            onRefresh={loadNeo}
          />
        )}

        {activeTab === 'weather' && (
          <SpaceWeatherPanel
            report={weatherReport}
            loading={loadingWeather}
            onRefresh={loadWeather}
          />
        )}

        {activeTab === 'architecture' && (
          <ArchitectureInspector
            diagnostics={diagnostics}
            liveBrokerFeed={liveBrokerFeed}
            livePipelineTraces={liveTraces}
            onRefresh={loadDiagnostics}
          />
        )}
      </main>
    </div>
  );
}
