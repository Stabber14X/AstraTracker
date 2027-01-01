export const BROKER_MODULE_OPTIONS = Symbol('BROKER_MODULE_OPTIONS');
export const ORBITAL_MODULE_OPTIONS = Symbol('ORBITAL_MODULE_OPTIONS');

export const IS_PUBLIC_KEY = 'isPublic';
export const TRACK_METRIC_KEY = 'trackMetric';

export const SCIENTIFIC_CONSTANTS = {
  /** Earth gravitational parameter (km^3 / s^2) */
  MU_EARTH_KM3_S2: 398600.4418,
  /** Mean Earth equatorial radius (km) */
  EARTH_RADIUS_KM: 6378.137,
  /** Speed of light in vacuum (km/s) */
  SPEED_OF_LIGHT_KM_S: 299792.458,
  /** 1 Lunar Distance in km */
  LUNAR_DISTANCE_KM: 384400,
  /** 1 Astronomical Unit in km */
  AU_KM: 149597870.7,
  /** 1 Megaton TNT in Joules */
  MEGATON_TNT_JOULES: 4.184e15,
  /** Default asteroid mean bulk density (kg/m^3, stony S-type) */
  DEFAULT_ASTEROID_DENSITY_KG_M3: 2600,
} as const;

export const DOMAIN_EVENTS = {
  LIFECYCLE_RECORDED: 'lifecycle.recorded',
  PIPELINE_TRACE: 'pipeline.trace',
  TLE_SYNCED: 'orbital.tle.synced',
  TELEMETRY_TICK: 'telemetry.tick',
  CONJUNCTION_ALERT: 'conjunction.alert.detected',
  NEO_HAZARD_DETECTED: 'neo.pha.detected',
  SPACE_WEATHER_ALERT: 'spaceweather.storm.active',
  BROKER_MESSAGE: 'broker.message.logged',
} as const;

export const RMQ_ROUTING_KEYS = {
  ORBITAL_TELEMETRY: 'telemetry.orbital.snapshot',
  CONJUNCTION_ALERT: 'alerts.conjunction.detected',
  SPACE_WEATHER_ALERT: 'alerts.spaceweather.storm',
  NEO_HAZARD: 'alerts.neo.hazardous',
  PASS_PREDICTION_JOB: 'jobs.orbital.pass_prediction',
  TLE_REFRESHED: 'catalog.tle.refreshed',
} as const;
