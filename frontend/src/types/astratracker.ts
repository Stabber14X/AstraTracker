export interface Vector3D {
  x: number;
  y: number;
  z: number;
}

export interface KeplerianElements {
  inclinationDeg: number;
  eccentricity: number;
  raanDeg: number;
  argPerigeeDeg: number;
  meanAnomalyDeg: number;
  meanMotionRevPerDay: number;
  semiMajorAxisKm: number;
  apogeeKm: number;
  perigeeKm: number;
  orbitalPeriodMin: number;
  bstarDrag: number;
  epochIso: string;
  epochAgeDays: number;
  orbitRegime: 'LEO' | 'MEO' | 'GEO' | 'HEO';
}

export interface TopocentricLookAngles {
  azimuthDeg: number;
  elevationDeg: number;
  slantRangeKm: number;
  rangeRateKmS: number;
  dopplerVhf145MhzHz: number;
  dopplerUhf437MhzHz: number;
  dopplerSBand2200MhzHz: number;
  isVisibleAboveHorizon: boolean;
}

export interface SatelliteEphemeris {
  noradId: number;
  name: string;
  category: string;
  source: string;
  timestamp: string;
  geodetic: {
    latitudeDeg: number;
    longitudeDeg: number;
    altitudeKm: number;
  };
  eciPositionKm: Vector3D;
  eciVelocityKmS: Vector3D;
  speedKmS: number;
  footprintRadiusKm: number;
  illumination: 'SUNLIT' | 'PENUMBRA' | 'ECLIPSED';
  elements: KeplerianElements;
  lookAngles?: TopocentricLookAngles;
}

export interface SolarSubpoint {
  latitudeDeg: number;
  longitudeDeg: number;
  declinationDeg: number;
  rightAscensionDeg: number;
  eciUnitVector: Vector3D;
}

export interface OrbitalSnapshot {
  timestamp: string;
  totalTracked: number;
  liveCatalogSource: boolean;
  lastTleSyncIso: string | null;
  solarSubpoint: SolarSubpoint;
  satellites: SatelliteEphemeris[];
}

export interface GroundTrackPoint {
  timestamp: string;
  latitudeDeg: number;
  longitudeDeg: number;
  altitudeKm: number;
  isPast: boolean;
}

export interface IssVerificationData {
  source: string;
  timestamp: string;
  latitudeDeg: number;
  longitudeDeg: number;
  altitudeKm: number;
  velocityKmS: number;
  visibility: string;
  footprintKm: number;
}

export interface SatelliteDetailResponse {
  ephemeris: SatelliteEphemeris;
  tle: { line1: string; line2: string };
  groundTrack: GroundTrackPoint[];
  issCrossValidation?: IssVerificationData | null;
  observer: {
    latitudeDeg: number;
    longitudeDeg: number;
    altitudeKm: number;
    name: string;
  };
}

export interface PredictedPass {
  noradId: number;
  satelliteName: string;
  aosIso: string;
  tcaIso: string;
  losIso: string;
  durationSec: number;
  maxElevationDeg: number;
  aosAzimuthDeg: number;
  tcaAzimuthDeg: number;
  losAzimuthDeg: number;
  minSlantRangeKm: number;
  opticallyVisible: boolean;
  sunlitAtTca: boolean;
}

export interface ObserverStation {
  id: string;
  name: string;
  latitudeDeg: number;
  longitudeDeg: number;
  altitudeKm: number;
  description: string;
  createdAt: string;
}

export interface ConjunctionPair {
  id: string;
  primaryNoradId: number;
  primaryName: string;
  secondaryNoradId: number;
  secondaryName: string;
  currentSeparationKm: number;
  minSeparationKm: number;
  relativeVelocityKmS: number;
  tcaIso: string;
  riskLevel: 'NOMINAL' | 'ADVISORY' | 'WARNING' | 'CRITICAL';
}

export interface ConjunctionReport {
  scannedAt: string;
  objectsEvaluated: number;
  pairsEvaluated: number;
  lookaheadMinutes: number;
  stepSeconds: number;
  thresholdKm: number;
  closestApproach: ConjunctionPair | null;
  flaggedConjunctions: ConjunctionPair[];
  topClosestPairs: ConjunctionPair[];
}

export interface AnalyzedNeoObject {
  id: string;
  name: string;
  nasaJplUrl: string;
  absoluteMagnitudeH: number;
  estimatedDiameterMinM: number;
  estimatedDiameterMaxM: number;
  estimatedDiameterMeanM: number;
  isPotentiallyHazardous: boolean;
  closeApproachDateFull: string;
  relativeVelocityKmS: number;
  missDistanceKm: number;
  missDistanceLunar: number;
  orbitingBody: string;
  estimatedMassKg: number;
  kineticEnergyMegatonsTnt: number;
  hazardIndexScore: number;
}

export interface NeoFeedReport {
  fetchedAt: string;
  source: string;
  liveApiUsed: boolean;
  startDate: string;
  endDate: string;
  totalCount: number;
  potentiallyHazardousCount: number;
  closestApproach: AnalyzedNeoObject | null;
  highestEnergyObject: AnalyzedNeoObject | null;
  objects: AnalyzedNeoObject[];
}

export interface SpaceWeatherReport {
  fetchedAt: string;
  source: string;
  liveApiUsed: boolean;
  lookbackDays: number;
  maxKpIndex: number;
  noaaGeomagneticScale: 'G0' | 'G1' | 'G2' | 'G3' | 'G4' | 'G5';
  leoAtmosphericDragAdvisory: 'NOMINAL' | 'ELEVATED' | 'SEVERE';
  dragAdvisorySummary: string;
  solarFlares: Array<{
    flrId: string;
    beginTime: string;
    peakTime: string;
    classType: string;
    sourceLocation: string;
    activeRegionNum: number | null;
    note: string;
  }>;
  geomagneticStorms: Array<{
    gstId: string;
    startTime: string;
    maxKpIndex: number;
    noaaScale: string;
    kpReadings: Array<{ observedTime: string; kpIndex: number }>;
  }>;
  cmes: Array<{
    activityId: string;
    startTime: string;
    speedKmS: number | null;
    halfAngleDeg: number | null;
    note: string;
  }>;
}

export interface DiagnosticsOverview {
  service: string;
  uptimeSeconds: number;
  nodeVersion: string;
  memoryMb: number;
  websocket: {
    namespace: string;
    connectedClients: number;
  };
  storage: {
    engine: string;
    dbPath: string;
    satellitesCached: number;
    observersStored: number;
    conjunctionAlertsStored: number;
    brokerAuditRecords: number;
  };
  broker: {
    mode: 'rabbitmq' | 'in-memory-fallback';
    connected: boolean;
    urlMasked: string;
    exchange: string;
    deadLetterExchange: string;
    queues: Array<{
      name: string;
      bindingPattern: string;
      messagesConsumed: number;
    }>;
    publishedCount: number;
    consumedCount: number;
    lastError: string | null;
  };
  diScopesLiveProof: {
    singletonControllerInstanceId: string;
    requestScopedProviderId: string;
    transientProviderId: string;
    explanation: string;
  };
  lifecycleHooks: Array<{
    id: number;
    hook: string;
    component: string;
    detail: string;
    timestamp: string;
    uptimeMs: number;
  }>;
  recentPipelineTraces: Array<{
    requestId: string;
    method: string;
    path: string;
    statusCode: number;
    durationMs: number;
    metric?: string;
    guardPassed: boolean;
    stages: string[];
    timestamp: string;
  }>;
  recentBrokerMessages: Array<{
    id: string;
    exchange: string;
    routingKey: string;
    timestamp: string;
    mode: 'rabbitmq' | 'in-memory-fallback';
    payload: Record<string, unknown>;
  }>;
  requestTrace?: {
    requestId: string;
    requestScopeInstanceId: string;
    transientInstanceId: string;
    elapsedMs: number;
    steps: Array<{ step: string; durationMs: number }>;
  };
}
