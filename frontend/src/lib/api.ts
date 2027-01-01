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

function normalizeOrigin(raw: string | undefined, fallback: string): string {
  if (!raw || raw.trim().length === 0) return fallback;
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw.replace(/\/$/, '');
  }
  return `https://${raw.replace(/\/$/, '')}`;
}

export const API_BASE = normalizeOrigin(
  process.env.NEXT_PUBLIC_API_URL,
  'http://localhost:4000',
);
export const WS_BASE = normalizeOrigin(
  process.env.NEXT_PUBLIC_WS_URL,
  'http://localhost:4000',
);
export const API_KEY =
  process.env.NEXT_PUBLIC_API_KEY ?? 'astra-science-dev-key';

interface Envelope<T> {
  ok: boolean;
  meta?: {
    requestId: string;
    timestamp: string;
    processingTimeMs: number;
    pipeline: string[];
  };
  data: T;
  error?: { message: string | string[] };
}

async function apiFetch<T>(
  path: string,
  options?: RequestInit & { protectedRoute?: boolean },
): Promise<{ data: T; meta?: Envelope<T>['meta'] }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options?.headers as Record<string, string> | undefined),
  };
  if (options?.protectedRoute) {
    headers['X-API-Key'] = API_KEY;
  }

  const res = await fetch(`${API_BASE}/api/v1${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });

  const json = (await res.json()) as Envelope<T>;
  if (!res.ok || !json.ok) {
    const msg = Array.isArray(json.error?.message)
      ? json.error?.message.join(', ')
      : json.error?.message ?? `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return { data: json.data, meta: json.meta };
}

export const astraApi = {
  getSatellites: (params?: {
    category?: string;
    search?: string;
    lat?: number;
    lon?: number;
    altKm?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.category) qs.set('category', params.category);
    if (params?.search) qs.set('search', params.search);
    if (params?.lat !== undefined) qs.set('lat', String(params.lat));
    if (params?.lon !== undefined) qs.set('lon', String(params.lon));
    if (params?.altKm !== undefined) qs.set('altKm', String(params.altKm));
    const q = qs.toString();
    return apiFetch<OrbitalSnapshot>(`/orbital/satellites${q ? `?${q}` : ''}`);
  },

  getSatelliteDetail: (
    noradId: number,
    observer?: { lat: number; lon: number; altKm: number; name: string },
  ) => {
    const qs = new URLSearchParams();
    if (observer) {
      qs.set('lat', String(observer.lat));
      qs.set('lon', String(observer.lon));
      qs.set('altKm', String(observer.altKm));
      qs.set('stationName', observer.name);
    }
    const q = qs.toString();
    return apiFetch<SatelliteDetailResponse>(
      `/orbital/satellites/${noradId}${q ? `?${q}` : ''}`,
    );
  },

  predictPasses: (
    noradId: number,
    params: {
      lat: number;
      lon: number;
      altKm?: number;
      hours?: number;
      minElevationDeg?: number;
    },
  ) => {
    const qs = new URLSearchParams({
      lat: String(params.lat),
      lon: String(params.lon),
      altKm: String(params.altKm ?? 0.5),
      hours: String(params.hours ?? 24),
      minElevationDeg: String(params.minElevationDeg ?? 10),
    });
    return apiFetch<{ passes: PredictedPass[]; satelliteName: string }>(
      `/orbital/satellites/${noradId}/passes?${qs.toString()}`,
    );
  },

  syncTles: () =>
    apiFetch<{ count: number; liveSourceUsed: boolean; syncedAt: string }>(
      '/orbital/sync',
      { method: 'POST', protectedRoute: true },
    ),

  getObservers: () => apiFetch<ObserverStation[]>('/orbital/observers'),

  createObserver: (payload: {
    name: string;
    latitudeDeg: number;
    longitudeDeg: number;
    altitudeKm: number;
    description: string;
  }) =>
    apiFetch<ObserverStation>('/orbital/observers', {
      method: 'POST',
      protectedRoute: true,
      body: JSON.stringify(payload),
    }),

  getConjunctions: () =>
    apiFetch<{ report: ConjunctionReport; history: any[] }>(
      '/orbital/conjunctions',
    ),

  runConjunctionScan: (payload: {
    lookaheadMinutes: number;
    stepSeconds: number;
    thresholdKm: number;
  }) =>
    apiFetch<{ report: ConjunctionReport }>('/orbital/conjunctions/scan', {
      method: 'POST',
      protectedRoute: true,
      body: JSON.stringify(payload),
    }),

  getNeoFeed: (days = 5) => apiFetch<NeoFeedReport>(`/nasa/neo?days=${days}`),

  getSpaceWeather: (lookbackDays = 14) =>
    apiFetch<SpaceWeatherReport>(
      `/nasa/space-weather?lookbackDays=${lookbackDays}`,
    ),

  getDiagnosticsOverview: () =>
    apiFetch<DiagnosticsOverview>('/diagnostics/overview'),

  publishTestBrokerMessage: (
    routingKey: string,
    payload: Record<string, unknown>,
  ) =>
    apiFetch<{ envelope: any }>('/diagnostics/broker/publish', {
      method: 'POST',
      protectedRoute: true,
      body: JSON.stringify({ routingKey, payload }),
    }),
};
