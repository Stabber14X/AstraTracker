'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Cpu,
  Database,
  ExternalLink,
  GitBranch,
  Layers,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { API_BASE, astraApi } from '@/lib/api';
import type { DiagnosticsOverview } from '@/types/astratracker';

interface ArchitectureInspectorProps {
  diagnostics: DiagnosticsOverview | null;
  liveBrokerFeed: Array<{
    id: string;
    exchange: string;
    routingKey: string;
    timestamp: string;
    mode: string;
    payload: Record<string, unknown>;
  }>;
  livePipelineTraces: DiagnosticsOverview['recentPipelineTraces'];
  onRefresh: () => void;
}

const PIPELINE_STAGES = [
  { name: 'Middleware', detail: 'X-Request-Id' },
  { name: 'Guards', detail: 'Throttler + API Key' },
  { name: 'Interceptors', detail: 'Metrics + Envelope' },
  { name: 'Pipes', detail: 'Validation + Norad' },
  { name: 'Domain Engine', detail: 'SGP4 / NASA' },
  { name: 'EventEmitter2', detail: 'Async Decoupling' },
  { name: 'RabbitMQ AMQP', detail: 'Topic + DLX' },
  { name: 'Socket.IO', detail: '/telemetry WS' },
];

export function ArchitectureInspector({
  diagnostics,
  liveBrokerFeed,
  livePipelineTraces,
  onRefresh,
}: ArchitectureInspectorProps) {
  const [routingKey, setRoutingKey] = useState('alerts.conjunction.manual_test');
  const [note, setNote] = useState('Live AMQP topic routing verification');
  const [publishing, setPublishing] = useState(false);
  const [publishFeedback, setPublishFeedback] = useState<string | null>(null);
  const [probeCount, setProbeCount] = useState(0);
  const [expandedMsgId, setExpandedMsgId] = useState<string | null>(null);
  const prevReqIdRef = useRef<string | null>(null);
  const [scopeChanged, setScopeChanged] = useState(false);

  useEffect(() => {
    const reqId = diagnostics?.diScopesLiveProof.requestScopedProviderId ?? null;
    if (reqId && prevReqIdRef.current && prevReqIdRef.current !== reqId) {
      setScopeChanged(true);
      const t = setTimeout(() => setScopeChanged(false), 1600);
      prevReqIdRef.current = reqId;
      return () => clearTimeout(t);
    }
    prevReqIdRef.current = reqId;
  }, [diagnostics?.diScopesLiveProof.requestScopedProviderId]);

  const handleReprobe = () => {
    setProbeCount((c) => c + 1);
    onRefresh();
  };

  const handlePublishTest = async () => {
    setPublishing(true);
    setPublishFeedback(null);
    try {
      const res = await astraApi.publishTestBrokerMessage(routingKey, {
        note,
        verifiedAt: new Date().toISOString(),
      });
      setPublishFeedback(
        `Published ${res.data.envelope.id} → ${res.data.envelope.exchange} (${res.data.envelope.mode})`,
      );
      onRefresh();
    } catch (err) {
      setPublishFeedback(
        err instanceof Error ? err.message : 'Failed to publish',
      );
    } finally {
      setPublishing(false);
    }
  };

  const mergedBrokerMessages =
    liveBrokerFeed.length > 0
      ? liveBrokerFeed
      : diagnostics?.recentBrokerMessages ?? [];

  const mergedTraces =
    livePipelineTraces.length > 0
      ? livePipelineTraces
      : diagnostics?.recentPipelineTraces ?? [];

  const maxBootMs = Math.max(
    1,
    ...(diagnostics?.lifecycleHooks.map((h) => h.uptimeMs) ?? [1]),
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="hud-panel flex flex-col justify-between gap-3 rounded-xl p-5 lg:flex-row lg:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-violet-400/35 bg-violet-500/15 text-violet-300">
            <Layers className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-white">
              NestJS Full-Stack Architecture, DI Scopes & RabbitMQ Inspector
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Live runtime telemetry into Module Lifecycles, Request/Singleton/Transient DI Scopes, Request Pipeline Traces, SQLite WAL persistence, and RabbitMQ AMQP topic routing.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`${API_BASE}/api/docs`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/20"
          >
            Swagger OpenAPI
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            onClick={handleReprobe}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-violet-400"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Re-Probe DI Scopes {probeCount > 0 ? `(#${probeCount})` : ''}
          </button>
        </div>
      </div>

      {/* Visual NestJS Execution Pipeline Flow Strip */}
      <div className="hud-panel rounded-xl p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="font-display text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            End-to-End Request & Event Pipeline Topology
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[10px] text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            ALL STAGES INSTRUMENTED
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {PIPELINE_STAGES.map((stage, idx) => (
            <React.Fragment key={stage.name}>
              <div className="hud-inset flex-1 min-w-[110px] rounded-lg px-2.5 py-2">
                <div className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                  <span className="text-[11px] font-semibold text-slate-100">
                    {stage.name}
                  </span>
                </div>
                <div className="mt-0.5 font-mono-tabular text-[9px] text-slate-500">
                  {stage.detail}
                </div>
              </div>
              {idx < PIPELINE_STAGES.length - 1 && (
                <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-600 xl:block" />
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      {diagnostics && (
        <>
          {/* 3-Column Diagnostics Core */}
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Live Proof of NestJS DI Scopes */}
            <div className="hud-panel rounded-xl border-t-2 border-t-violet-400/60 p-4">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-wider text-violet-300">
                  <Cpu className="h-4 w-4" />
                  Live DI Scopes Proof
                </h3>
                {scopeChanged && (
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono-tabular text-[9px] font-semibold text-emerald-300">
                    ROTATED
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Click &ldquo;Re-Probe DI Scopes&rdquo; to confirm Singleton stays fixed while Request & Transient allocate fresh IDs:
              </p>
              <div className="mt-3 space-y-2 font-mono-tabular text-[11px]">
                <div className="hud-inset flex items-center justify-between rounded-lg px-2.5 py-2">
                  <div>
                    <div className="text-slate-300">Scope.DEFAULT</div>
                    <div className="text-[9px] text-slate-500">Persistent Singleton</div>
                  </div>
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                    {diagnostics.diScopesLiveProof.singletonControllerInstanceId}
                  </span>
                </div>
                <div
                  className={`hud-inset flex items-center justify-between rounded-lg px-2.5 py-2 transition ${
                    scopeChanged ? 'ring-1 ring-sky-400/60' : ''
                  }`}
                >
                  <div>
                    <div className="text-slate-300">Scope.REQUEST</div>
                    <div className="text-[9px] text-slate-500">Per-HTTP Request</div>
                  </div>
                  <span className="rounded bg-sky-500/15 px-2 py-0.5 text-sky-300">
                    {diagnostics.diScopesLiveProof.requestScopedProviderId}
                  </span>
                </div>
                <div
                  className={`hud-inset flex items-center justify-between rounded-lg px-2.5 py-2 transition ${
                    scopeChanged ? 'ring-1 ring-amber-400/60' : ''
                  }`}
                >
                  <div>
                    <div className="text-slate-300">Scope.TRANSIENT</div>
                    <div className="text-[9px] text-slate-500">Per-Injection Token</div>
                  </div>
                  <span className="rounded bg-amber-500/15 px-2 py-0.5 text-amber-300">
                    {diagnostics.diScopesLiveProof.transientProviderId}
                  </span>
                </div>
              </div>
            </div>

            {/* RabbitMQ Topology & Queues */}
            <div className="hud-panel rounded-xl border-t-2 border-t-sky-400/60 p-4">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
                  <Radio className="h-4 w-4" />
                  RabbitMQ AMQP Topology
                </h3>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono-tabular text-[9px] font-semibold uppercase ${
                    diagnostics.broker.connected
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {diagnostics.broker.mode}
                </span>
              </div>
              <div className="mt-2.5 space-y-1.5 font-mono-tabular text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-500">Topic Exchange</span>
                  <span className="text-sky-200">{diagnostics.broker.exchange}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Dead-Letter Exch</span>
                  <span className="text-rose-300">
                    {diagnostics.broker.deadLetterExchange}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Published / Consumed</span>
                  <span className="text-emerald-300">
                    {diagnostics.broker.publishedCount} /{' '}
                    {diagnostics.broker.consumedCount}
                  </span>
                </div>
              </div>
              <div className="mt-3 space-y-1.5">
                {diagnostics.broker.queues.map((q) => (
                  <div
                    key={q.name}
                    className="hud-inset flex items-center justify-between rounded-lg px-2.5 py-2 font-mono-tabular text-[10px]"
                  >
                    <div>
                      <div className="font-semibold text-slate-200">{q.name}</div>
                      <div className="text-slate-500">bind: {q.bindingPattern}</div>
                    </div>
                    <span className="rounded bg-sky-500/15 px-2 py-0.5 text-sky-300">
                      {q.messagesConsumed} msg
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Runtime, SQLite WAL & Interactive Test Publisher */}
            <div className="hud-panel rounded-xl border-t-2 border-t-emerald-400/60 p-4">
              <h3 className="flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-wider text-emerald-300">
                <Database className="h-4 w-4" />
                SQLite WAL & Live AMQP Publisher
              </h3>
              <div className="mt-2.5 grid grid-cols-2 gap-2 font-mono-tabular text-[11px]">
                <div className="hud-inset rounded-lg p-2">
                  <div className="text-[9px] text-slate-500">NODE / MEMORY</div>
                  <div className="mt-0.5 text-slate-200">
                    {diagnostics.nodeVersion} · {diagnostics.memoryMb} MB
                  </div>
                </div>
                <div className="hud-inset rounded-lg p-2">
                  <div className="text-[9px] text-slate-500">WS / UPTIME</div>
                  <div className="mt-0.5 text-slate-200">
                    {diagnostics.websocket.connectedClients} ws ·{' '}
                    {diagnostics.uptimeSeconds}s
                  </div>
                </div>
              </div>

              <div className="mt-3 space-y-2 border-t border-white/[0.07] pt-3">
                <div className="font-mono-tabular text-[9px] uppercase tracking-widest text-slate-400">
                  Publish Protected AMQP Topic Event (ApiKeyGuard)
                </div>
                <select
                  value={routingKey}
                  onChange={(e) => setRoutingKey(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#060912] px-2.5 py-1.5 font-mono-tabular text-[11px] text-slate-200 focus:border-sky-400/60 focus:outline-none"
                >
                  <option value="alerts.conjunction.manual_test">
                    alerts.conjunction.manual_test → astratracker.alerts
                  </option>
                  <option value="jobs.orbital.pass_prediction">
                    jobs.orbital.pass_prediction → astratracker.jobs
                  </option>
                  <option value="telemetry.orbital.probe">
                    telemetry.orbital.probe → astratracker.telemetry
                  </option>
                </select>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="flex-1 rounded-lg border border-white/[0.1] bg-[#060912] px-2.5 py-1.5 text-xs text-slate-200 focus:border-sky-400/60 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={publishing}
                    onClick={handlePublishTest}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                  >
                    <Send className="h-3 w-3" />
                    Send
                  </button>
                </div>
                {publishFeedback && (
                  <div className="rounded bg-emerald-500/10 px-2 py-1 font-mono-tabular text-[10px] text-emerald-300">
                    {publishFeedback}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Lifecycle Waterfall Timeline + Live Broker Message Stream */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="hud-panel rounded-xl p-4">
              <h3 className="mb-3 flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
                <GitBranch className="h-4 w-4" />
                NestJS Lifecycle Hooks Waterfall ({diagnostics.lifecycleHooks.length})
              </h3>
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {diagnostics.lifecycleHooks.map((ev) => {
                  const pct = Math.max(4, (ev.uptimeMs / maxBootMs) * 100);
                  return (
                    <div
                      key={ev.id}
                      className="hud-inset rounded-lg p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between font-mono-tabular">
                        <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-violet-200">
                          {ev.hook}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          +{ev.uptimeMs} ms
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-200">
                          {ev.component}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {ev.detail}
                      </div>
                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.05]">
                        <div
                          className="h-full rounded-full bg-violet-400/70"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="hud-panel rounded-xl p-4">
              <h3 className="mb-3 flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-wider text-amber-300">
                <Radio className="h-4 w-4" />
                Live RabbitMQ Exchange Stream (Click to Inspect JSON)
              </h3>
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1 font-mono-tabular">
                {mergedBrokerMessages.slice(0, 15).map((m) => {
                  const expanded = expandedMsgId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setExpandedMsgId((prev) => (prev === m.id ? null : m.id))
                      }
                      className="hud-inset block w-full rounded-lg p-2.5 text-left text-[11px] transition hover:border-sky-400/35"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sky-300">
                          {m.routingKey}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {m.timestamp.slice(11, 19)}Z
                        </span>
                      </div>
                      {expanded ? (
                        <pre className="mt-2 overflow-x-auto rounded bg-black/40 p-2 text-[10px] text-slate-300">
                          {JSON.stringify(m.payload, null, 2)}
                        </pre>
                      ) : (
                        <div className="mt-1 truncate text-[10px] text-slate-400">
                          {JSON.stringify(m.payload)}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live HTTP Request Pipeline Traces Table */}
          <div className="hud-panel overflow-hidden rounded-xl">
            <div className="border-b border-white/[0.07] px-4 py-3">
              <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-emerald-300">
                Live NestJS HTTP Pipeline Traces
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-[#070b13] text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-2.5">Method / Endpoint</th>
                    <th className="px-3 py-2.5">Request ID</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Latency</th>
                    <th className="px-4 py-2.5">Execution Stages</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] font-mono-tabular text-[11px]">
                  {mergedTraces.slice(0, 12).map((t, idx) => {
                    const latPct = Math.min(100, (t.durationMs / 150) * 100);
                    return (
                      <tr
                        key={`${t.requestId}-${idx}`}
                        className="transition hover:bg-white/[0.03] odd:bg-white/[0.01]"
                      >
                        <td className="px-4 py-2.5">
                          <span className="mr-1.5 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                            {t.method}
                          </span>
                          <span className="text-slate-200">{t.path}</span>
                        </td>
                        <td className="px-3 py-2.5 text-slate-400">
                          {t.requestId}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              t.statusCode < 400
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {t.statusCode}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="w-12 text-amber-300">
                              {t.durationMs} ms
                            </span>
                            <div className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-white/[0.07] sm:block">
                              <div
                                className="h-full rounded-full bg-amber-400"
                                style={{ width: `${Math.max(8, latPct)}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {t.stages.map((st, sIdx) => (
                              <span
                                key={sIdx}
                                className="rounded border border-white/[0.07] bg-white/[0.03] px-1.5 py-0.5 text-[9px] text-slate-300"
                              >
                                {st}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
