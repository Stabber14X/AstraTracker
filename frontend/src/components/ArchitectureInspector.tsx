'use client';

import React, { useState } from 'react';
import {
  Cpu,
  Database,
  ExternalLink,
  GitBranch,
  Layers,
  Radio,
  RefreshCw,
  Send,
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

export function ArchitectureInspector({
  diagnostics,
  liveBrokerFeed,
  livePipelineTraces,
  onRefresh,
}: ArchitectureInspectorProps) {
  const [routingKey, setRoutingKey] = useState('alerts.conjunction.manual_test');
  const [note, setNote] = useState('Supervisor live AMQP topic routing verification');
  const [publishing, setPublishing] = useState(false);
  const [publishFeedback, setPublishFeedback] = useState<string | null>(null);

  const handlePublishTest = async () => {
    setPublishing(true);
    setPublishFeedback(null);
    try {
      const res = await astraApi.publishTestBrokerMessage(routingKey, {
        note,
        verifiedAt: new Date().toISOString(),
      });
      setPublishFeedback(
        `Published ${res.data.envelope.id} to ${res.data.envelope.exchange} (${res.data.envelope.mode})`,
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

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-violet-500/30 bg-[#0b1326] p-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2 text-violet-300">
            <Layers className="h-5 w-5" />
            <h2 className="text-base font-semibold">
              NestJS Full-Stack Architecture, Lifecycles, DI Scopes & RabbitMQ Live Inspector
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Real-time observability into NestJS Module Lifecycles, Request/Singleton/Transient DI Scopes, Middleware → Guard → Pipe → Interceptor → Exception Filter pipeline, EventEmitter2, and RabbitMQ AMQP routing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`${API_BASE}/api/docs`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
          >
            Swagger OpenAPI Docs
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-violet-400"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Re-Probe DI Scopes
          </button>
        </div>
      </div>

      {diagnostics && (
        <>
          {/* Live Proof of NestJS DI Scopes + System Runtime */}
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-xl border border-violet-500/25 bg-[#0b1326] p-4">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-300">
                <Cpu className="h-4 w-4" />
                Live NestJS DI Scopes Proof
              </h3>
              <p className="mt-1 text-[11px] text-slate-400">
                Click &ldquo;Re-Probe DI Scopes&rdquo; to watch Singleton remain constant while Request-Scoped & Transient providers allocate fresh instances per request:
              </p>
              <div className="mt-3 space-y-2 font-mono-tabular text-xs">
                <div className="flex justify-between rounded bg-[#070d1c] px-2.5 py-1.5">
                  <span className="text-slate-400">Scope.DEFAULT</span>
                  <span className="text-emerald-300">
                    {diagnostics.diScopesLiveProof.singletonControllerInstanceId}
                  </span>
                </div>
                <div className="flex justify-between rounded bg-[#070d1c] px-2.5 py-1.5">
                  <span className="text-slate-400">Scope.REQUEST</span>
                  <span className="text-cyan-300">
                    {diagnostics.diScopesLiveProof.requestScopedProviderId}
                  </span>
                </div>
                <div className="flex justify-between rounded bg-[#070d1c] px-2.5 py-1.5">
                  <span className="text-slate-400">Scope.TRANSIENT</span>
                  <span className="text-amber-300">
                    {diagnostics.diScopesLiveProof.transientProviderId}
                  </span>
                </div>
              </div>
            </div>

            {/* RabbitMQ Topology & Status */}
            <div className="rounded-xl border border-cyan-500/20 bg-[#0b1326] p-4">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
                  <Radio className="h-4 w-4" />
                  RabbitMQ AMQP Topology
                </h3>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    diagnostics.broker.connected
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {diagnostics.broker.mode}
                </span>
              </div>
              <div className="mt-2 space-y-1.5 font-mono-tabular text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-400">Topic Exchange</span>
                  <span className="text-cyan-200">{diagnostics.broker.exchange}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Dead-Letter Exch</span>
                  <span className="text-rose-300">
                    {diagnostics.broker.deadLetterExchange}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Published / Consumed</span>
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
                    className="flex items-center justify-between rounded bg-[#070d1c] px-2.5 py-1.5 font-mono-tabular text-[10px]"
                  >
                    <div>
                      <div className="font-semibold text-slate-200">{q.name}</div>
                      <div className="text-slate-500">bind: {q.bindingPattern}</div>
                    </div>
                    <span className="rounded bg-cyan-500/15 px-2 py-0.5 text-cyan-300">
                      {q.messagesConsumed} msg
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Runtime & Persistence + Test Publisher */}
            <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                <Database className="h-4 w-4" />
                SQLite WAL & Live AMQP Publisher
              </h3>
              <div className="mt-2 grid grid-cols-2 gap-2 font-mono-tabular text-[11px]">
                <div className="rounded bg-[#070d1c] p-2">
                  <div className="text-[10px] text-slate-500">Node / RSS</div>
                  <div className="text-slate-200">
                    {diagnostics.nodeVersion} • {diagnostics.memoryMb} MB
                  </div>
                </div>
                <div className="rounded bg-[#070d1c] p-2">
                  <div className="text-[10px] text-slate-500">WS / Uptime</div>
                  <div className="text-slate-200">
                    {diagnostics.websocket.connectedClients} ws •{' '}
                    {diagnostics.uptimeSeconds}s
                  </div>
                </div>
              </div>

              <div className="mt-3 space-y-2 border-t border-slate-800 pt-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Test RabbitMQ Topic Publish (Protected by ApiKeyGuard)
                </div>
                <select
                  value={routingKey}
                  onChange={(e) => setRoutingKey(e.target.value)}
                  className="w-full rounded border border-slate-700 bg-[#060c1a] px-2 py-1.5 font-mono-tabular text-[11px] text-slate-200"
                >
                  <option value="alerts.conjunction.manual_test">
                    alerts.conjunction.manual_test (→ astratracker.alerts)
                  </option>
                  <option value="jobs.orbital.pass_prediction">
                    jobs.orbital.pass_prediction (→ astratracker.jobs)
                  </option>
                  <option value="telemetry.orbital.probe">
                    telemetry.orbital.probe (→ astratracker.telemetry)
                  </option>
                </select>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="flex-1 rounded border border-slate-700 bg-[#060c1a] px-2 py-1 text-xs text-slate-200"
                  />
                  <button
                    type="button"
                    disabled={publishing}
                    onClick={handlePublishTest}
                    className="inline-flex items-center gap-1 rounded bg-emerald-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    <Send className="h-3 w-3" />
                    Send
                  </button>
                </div>
                {publishFeedback && (
                  <div className="text-[10px] font-mono-tabular text-emerald-300">
                    {publishFeedback}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* NestJS Lifecycle Hooks Timeline + Live Broker Stream */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
              <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
                <GitBranch className="h-4 w-4" />
                NestJS Lifecycle Hooks Execution Timeline ({diagnostics.lifecycleHooks.length})
              </h3>
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {diagnostics.lifecycleHooks.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-lg border border-slate-800/80 bg-[#070d1c] p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between font-mono-tabular">
                      <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-violet-200">
                        {ev.hook}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        +{ev.uptimeMs}ms
                      </span>
                    </div>
                    <div className="mt-1 font-semibold text-slate-200">
                      {ev.component}
                    </div>
                    <div className="text-[11px] text-slate-400">{ev.detail}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
              <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                <Radio className="h-4 w-4" />
                Live RabbitMQ Exchange Message Stream
              </h3>
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1 font-mono-tabular">
                {mergedBrokerMessages.slice(0, 15).map((m) => (
                  <div
                    key={m.id}
                    className="rounded-lg border border-slate-800/80 bg-[#070d1c] p-2.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-cyan-300">
                        {m.routingKey}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {m.timestamp.slice(11, 19)}Z
                      </span>
                    </div>
                    <div className="mt-1 truncate text-[10px] text-slate-400">
                      {JSON.stringify(m.payload)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Live HTTP Request Lifecycle Pipeline Traces */}
          <div className="rounded-xl border border-slate-800 bg-[#0b1326] p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Live NestJS Request Processing Pipeline Traces (Middleware → Guard → Interceptor → Pipe → Handler)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="py-2 pr-3">Method / Endpoint</th>
                    <th className="py-2 pr-3">Request ID</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Latency</th>
                    <th className="py-2">Pipeline Execution Stages</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono-tabular text-[11px]">
                  {mergedTraces.slice(0, 12).map((t, idx) => (
                    <tr key={`${t.requestId}-${idx}`} className="hover:bg-slate-800/25">
                      <td className="py-2 pr-3">
                        <span className="mr-1.5 rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                          {t.method}
                        </span>
                        <span className="text-slate-200">{t.path}</span>
                      </td>
                      <td className="py-2 pr-3 text-slate-400">{t.requestId}</td>
                      <td className="py-2 pr-3">
                        <span
                          className={
                            t.statusCode < 400
                              ? 'text-emerald-300'
                              : 'text-rose-300'
                          }
                        >
                          {t.statusCode}
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-amber-300">
                        {t.durationMs} ms
                      </td>
                      <td className="py-2 text-[10px] text-slate-400">
                        {t.stages.join(' → ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
