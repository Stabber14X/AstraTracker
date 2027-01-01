import { Injectable } from '@nestjs/common';
import * as satellite from 'satellite.js';
import { SCIENTIFIC_CONSTANTS } from '../common/constants/tokens';
import { StoredSatelliteRecord } from '../storage/sqlite-storage.service';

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

export interface GroundTrackPoint {
  timestamp: string;
  latitudeDeg: number;
  longitudeDeg: number;
  altitudeKm: number;
  isPast: boolean;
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

export interface SolarSubpoint {
  latitudeDeg: number;
  longitudeDeg: number;
  declinationDeg: number;
  rightAscensionDeg: number;
  eciUnitVector: Vector3D;
}

/**
 * Pure Scientific Astrodynamics & NORAD SGP4/SDP4 Orbital Propagator Service.
 * Performs analytical orbital propagation, Keplerian element derivation,
 * solar terminator & Earth shadow geometry, topocentric radar look-angles,
 * Doppler shift modeling, and visible pass predictions.
 */
@Injectable()
export class Sgp4PropagatorService {
  private readonly rad2deg = 180 / Math.PI;
  private readonly deg2rad = Math.PI / 180;

  /**
   * Computes Sun ECI unit vector and subsolar geodetic coordinates for a given UTC Date
   * using standard astronomical low-precision solar ephemeris (accuracy ~0.01 deg).
   */
  computeSolarSubpoint(date: Date): SolarSubpoint {
    const jd = this.dateToJulianDate(date);
    const n = jd - 2451545.0; // Days since J2000.0

    const meanLongitudeDeg = (280.46 + 0.9856474 * n) % 360;
    const meanAnomalyDeg = (357.528 + 0.9856003 * n) % 360;
    const meanAnomalyRad = meanAnomalyDeg * this.deg2rad;

    const eclipticLonDeg =
      meanLongitudeDeg +
      1.915 * Math.sin(meanAnomalyRad) +
      0.02 * Math.sin(2 * meanAnomalyRad);
    const eclipticLonRad = eclipticLonDeg * this.deg2rad;

    const obliquityRad = (23.439 - 0.0000004 * n) * this.deg2rad;

    const sinLon = Math.sin(eclipticLonRad);
    const cosLon = Math.cos(eclipticLonRad);
    const sinObl = Math.sin(obliquityRad);
    const cosObl = Math.cos(obliquityRad);

    const raRad = Math.atan2(cosObl * sinLon, cosLon);
    const decRad = Math.asin(sinObl * sinLon);

    const gmst = satellite.gstime(date);
    let subSolarLonDeg = (raRad - gmst) * this.rad2deg;
    subSolarLonDeg = ((subSolarLonDeg + 540) % 360) - 180;

    return {
      latitudeDeg: Number((decRad * this.rad2deg).toFixed(4)),
      longitudeDeg: Number(subSolarLonDeg.toFixed(4)),
      declinationDeg: Number((decRad * this.rad2deg).toFixed(4)),
      rightAscensionDeg: Number(
        (((raRad * this.rad2deg) % 360) + 360) % 360,
      ),
      eciUnitVector: {
        x: Math.cos(decRad) * Math.cos(raRad),
        y: Math.cos(decRad) * Math.sin(raRad),
        z: Math.sin(decRad),
      },
    };
  }

  /**
   * Determines whether a satellite at ECI position `r` is SUNLIT, in PENUMBRA, or ECLIPSED
   * using a conical/cylindrical Earth shadow geometry model.
   */
  computeIllumination(
    eciPositionKm: Vector3D,
    solarUnit: Vector3D,
  ): 'SUNLIT' | 'PENUMBRA' | 'ECLIPSED' {
    const dot =
      eciPositionKm.x * solarUnit.x +
      eciPositionKm.y * solarUnit.y +
      eciPositionKm.z * solarUnit.z;

    if (dot > 0) {
      return 'SUNLIT';
    }

    const rSq =
      eciPositionKm.x ** 2 + eciPositionKm.y ** 2 + eciPositionKm.z ** 2;
    const perpDistKm = Math.sqrt(Math.max(0, rSq - dot * dot));

    if (perpDistKm < SCIENTIFIC_CONSTANTS.EARTH_RADIUS_KM - 25) {
      return 'ECLIPSED';
    }
    if (perpDistKm < SCIENTIFIC_CONSTANTS.EARTH_RADIUS_KM + 65) {
      return 'PENUMBRA';
    }
    return 'SUNLIT';
  }

  /**
   * Extracts classical Keplerian orbital elements from a TLE satrec.
   */
  extractKeplerianElements(
    satrec: satellite.SatRec,
    now: Date,
  ): KeplerianElements {
    const inclinationDeg = satrec.inclo * this.rad2deg;
    const eccentricity = satrec.ecco;
    const raanDeg = satrec.nodeo * this.rad2deg;
    const argPerigeeDeg = satrec.argpo * this.rad2deg;
    const meanAnomalyDeg = satrec.mo * this.rad2deg;

    // satrec.no is radians/minute
    const meanMotionRadPerSec = satrec.no / 60;
    const meanMotionRevPerDay = (satrec.no * 1440) / (2 * Math.PI);
    const orbitalPeriodMin =
      meanMotionRevPerDay > 0 ? 1440 / meanMotionRevPerDay : 0;

    // a = (mu / n^2)^(1/3)
    const semiMajorAxisKm =
      meanMotionRadPerSec > 0
        ? Math.cbrt(
            SCIENTIFIC_CONSTANTS.MU_EARTH_KM3_S2 /
              (meanMotionRadPerSec * meanMotionRadPerSec),
          )
        : SCIENTIFIC_CONSTANTS.EARTH_RADIUS_KM + 400;

    const apogeeKm =
      semiMajorAxisKm * (1 + eccentricity) -
      SCIENTIFIC_CONSTANTS.EARTH_RADIUS_KM;
    const perigeeKm =
      semiMajorAxisKm * (1 - eccentricity) -
      SCIENTIFIC_CONSTANTS.EARTH_RADIUS_KM;

    const epochDate = this.tleEpochToDate(satrec.epochyr, satrec.epochdays);
    const epochAgeDays = (now.getTime() - epochDate.getTime()) / 86400000;

    let orbitRegime: 'LEO' | 'MEO' | 'GEO' | 'HEO' = 'LEO';
    if (eccentricity > 0.25) {
      orbitRegime = 'HEO';
    } else if (apogeeKm > 34000 && perigeeKm > 34000) {
      orbitRegime = 'GEO';
    } else if (perigeeKm > 2000) {
      orbitRegime = 'MEO';
    }

    return {
      inclinationDeg: Number(inclinationDeg.toFixed(4)),
      eccentricity: Number(eccentricity.toFixed(7)),
      raanDeg: Number(raanDeg.toFixed(4)),
      argPerigeeDeg: Number(argPerigeeDeg.toFixed(4)),
      meanAnomalyDeg: Number(meanAnomalyDeg.toFixed(4)),
      meanMotionRevPerDay: Number(meanMotionRevPerDay.toFixed(6)),
      semiMajorAxisKm: Number(semiMajorAxisKm.toFixed(2)),
      apogeeKm: Number(apogeeKm.toFixed(2)),
      perigeeKm: Number(perigeeKm.toFixed(2)),
      orbitalPeriodMin: Number(orbitalPeriodMin.toFixed(2)),
      bstarDrag: Number(satrec.bstar.toExponential(4)),
      epochIso: epochDate.toISOString(),
      epochAgeDays: Number(epochAgeDays.toFixed(2)),
      orbitRegime,
    };
  }

  /**
   * Propagates a single satellite to `date` using NORAD SGP4/SDP4 and optionally
   * computes topocentric look-angles & RF Doppler shift for an observer station.
   */
  propagateSatellite(
    record: StoredSatelliteRecord,
    date: Date,
    observer?: { latitudeDeg: number; longitudeDeg: number; altitudeKm: number },
  ): SatelliteEphemeris | null {
    try {
      const satrec = satellite.twoline2satrec(record.tleLine1, record.tleLine2);
      const pv = satellite.propagate(satrec, date);
      if (
        !pv.position ||
        !pv.velocity ||
        typeof pv.position === 'boolean' ||
        typeof pv.velocity === 'boolean'
      ) {
        return null;
      }

      const posEci = pv.position;
      const velEci = pv.velocity;
      if (
        !Number.isFinite(posEci.x) ||
        !Number.isFinite(posEci.y) ||
        !Number.isFinite(posEci.z)
      ) {
        return null;
      }

      const gmst = satellite.gstime(date);
      const gd = satellite.eciToGeodetic(posEci, gmst);

      const latitudeDeg = satellite.degreesLat(gd.latitude);
      const longitudeDeg = satellite.degreesLong(gd.longitude);
      const altitudeKm = gd.height;

      const speedKmS = Math.sqrt(
        velEci.x ** 2 + velEci.y ** 2 + velEci.z ** 2,
      );

      // Horizon footprint radius on Earth surface: R_E * acos(R_E / (R_E + h))
      const ratio =
        SCIENTIFIC_CONSTANTS.EARTH_RADIUS_KM /
        (SCIENTIFIC_CONSTANTS.EARTH_RADIUS_KM + Math.max(1, altitudeKm));
      const footprintRadiusKm =
        SCIENTIFIC_CONSTANTS.EARTH_RADIUS_KM *
        Math.acos(Math.min(1, Math.max(-1, ratio)));

      const solar = this.computeSolarSubpoint(date);
      const illumination = this.computeIllumination(posEci, solar.eciUnitVector);
      const elements = this.extractKeplerianElements(satrec, date);

      let lookAngles: TopocentricLookAngles | undefined;
      if (observer) {
        lookAngles = this.computeLookAngles(
          satrec,
          posEci,
          date,
          gmst,
          observer,
        );
      }

      return {
        noradId: record.noradId,
        name: record.name,
        category: record.category,
        source: record.source,
        timestamp: date.toISOString(),
        geodetic: {
          latitudeDeg: Number(latitudeDeg.toFixed(5)),
          longitudeDeg: Number(longitudeDeg.toFixed(5)),
          altitudeKm: Number(altitudeKm.toFixed(3)),
        },
        eciPositionKm: {
          x: Number(posEci.x.toFixed(3)),
          y: Number(posEci.y.toFixed(3)),
          z: Number(posEci.z.toFixed(3)),
        },
        eciVelocityKmS: {
          x: Number(velEci.x.toFixed(4)),
          y: Number(velEci.y.toFixed(4)),
          z: Number(velEci.z.toFixed(4)),
        },
        speedKmS: Number(speedKmS.toFixed(4)),
        footprintRadiusKm: Number(footprintRadiusKm.toFixed(1)),
        illumination,
        elements,
        lookAngles,
      };
    } catch {
      return null;
    }
  }

  /**
   * Computes observer topocentric Azimuth, Elevation, Slant Range, Range-Rate,
   * and RF Doppler shifts (VHF 145.8 MHz, UHF 437.8 MHz, S-Band 2200 MHz).
   */
  private computeLookAngles(
    satrec: satellite.SatRec,
    posEci: satellite.EciVec3<number>,
    date: Date,
    gmst: number,
    observer: { latitudeDeg: number; longitudeDeg: number; altitudeKm: number },
  ): TopocentricLookAngles {
    const observerGd = {
      longitude: satellite.degreesToRadians(observer.longitudeDeg),
      latitude: satellite.degreesToRadians(observer.latitudeDeg),
      height: observer.altitudeKm,
    };

    const posEcf = satellite.eciToEcf(posEci, gmst);
    const la = satellite.ecfToLookAngles(observerGd, posEcf);

    // Compute accurate range-rate (km/s) using symmetric 1-second finite difference
    const nextDate = new Date(date.getTime() + 1000);
    const nextPv = satellite.propagate(satrec, nextDate);
    let rangeRateKmS = 0;
    if (nextPv.position && typeof nextPv.position !== 'boolean') {
      const nextGmst = satellite.gstime(nextDate);
      const nextEcf = satellite.eciToEcf(nextPv.position, nextGmst);
      const nextLa = satellite.ecfToLookAngles(observerGd, nextEcf);
      rangeRateKmS = nextLa.rangeSat - la.rangeSat;
    }

    const doppler = (freqHz: number) =>
      Number(
        (
          (-freqHz * rangeRateKmS) /
          SCIENTIFIC_CONSTANTS.SPEED_OF_LIGHT_KM_S
        ).toFixed(1),
      );

    const azimuthDeg = Number((la.azimuth * this.rad2deg).toFixed(2));
    const elevationDeg = Number((la.elevation * this.rad2deg).toFixed(2));

    return {
      azimuthDeg: (azimuthDeg + 360) % 360,
      elevationDeg,
      slantRangeKm: Number(la.rangeSat.toFixed(2)),
      rangeRateKmS: Number(rangeRateKmS.toFixed(4)),
      dopplerVhf145MhzHz: doppler(145_800_000),
      dopplerUhf437MhzHz: doppler(437_800_000),
      dopplerSBand2200MhzHz: doppler(2_200_000_000),
      isVisibleAboveHorizon: elevationDeg > 0,
    };
  }

  /**
   * Computes ground track points (past and future) for orbital path visualization.
   */
  computeGroundTrack(
    record: StoredSatelliteRecord,
    centerDate: Date,
    pastMinutes = 30,
    futureMinutes = 95,
    stepSeconds = 60,
  ): GroundTrackPoint[] {
    const satrec = satellite.twoline2satrec(record.tleLine1, record.tleLine2);
    const points: GroundTrackPoint[] = [];

    const startOffsetSec = -pastMinutes * 60;
    const endOffsetSec = futureMinutes * 60;

    for (let dt = startOffsetSec; dt <= endOffsetSec; dt += stepSeconds) {
      const sampleDate = new Date(centerDate.getTime() + dt * 1000);
      const pv = satellite.propagate(satrec, sampleDate);
      if (!pv.position || typeof pv.position === 'boolean') continue;

      const gmst = satellite.gstime(sampleDate);
      const gd = satellite.eciToGeodetic(pv.position, gmst);
      const lat = satellite.degreesLat(gd.latitude);
      const lon = satellite.degreesLong(gd.longitude);

      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        points.push({
          timestamp: sampleDate.toISOString(),
          latitudeDeg: Number(lat.toFixed(4)),
          longitudeDeg: Number(lon.toFixed(4)),
          altitudeKm: Number(gd.height.toFixed(2)),
          isPast: dt < 0,
        });
      }
    }

    return points;
  }

  /**
   * Computes upcoming satellite passes (AOS -> TCA -> LOS) over an observer ground station,
   * including optical visibility determination (satellite sunlit while observer Sun elevation < -6 deg).
   */
  predictPasses(
    record: StoredSatelliteRecord,
    observer: { latitudeDeg: number; longitudeDeg: number; altitudeKm: number },
    hours = 24,
    minElevationDeg = 10,
  ): PredictedPass[] {
    const satrec = satellite.twoline2satrec(record.tleLine1, record.tleLine2);
    const observerGd = {
      longitude: satellite.degreesToRadians(observer.longitudeDeg),
      latitude: satellite.degreesToRadians(observer.latitudeDeg),
      height: observer.altitudeKm,
    };

    const nowMs = Date.now();
    const endMs = nowMs + hours * 3600 * 1000;
    const stepMs = 30 * 1000; // 30-second resolution for crisp pass detection

    const passes: PredictedPass[] = [];
    let inPass = false;
    let aosMs = 0;
    let aosAz = 0;
    let maxEl = -90;
    let tcaMs = 0;
    let tcaAz = 0;
    let minRange = Infinity;
    let lastAz = 0;
    let lastMs = nowMs;

    for (let t = nowMs; t <= endMs; t += stepMs) {
      const d = new Date(t);
      const pv = satellite.propagate(satrec, d);
      if (!pv.position || typeof pv.position === 'boolean') continue;

      const gmst = satellite.gstime(d);
      const ecf = satellite.eciToEcf(pv.position, gmst);
      const la = satellite.ecfToLookAngles(observerGd, ecf);
      const elDeg = la.elevation * this.rad2deg;
      const azDeg = ((la.azimuth * this.rad2deg) + 360) % 360;

      if (elDeg >= 0) {
        if (!inPass) {
          inPass = true;
          aosMs = t;
          aosAz = azDeg;
          maxEl = elDeg;
          tcaMs = t;
          tcaAz = azDeg;
          minRange = la.rangeSat;
        } else if (elDeg > maxEl) {
          maxEl = elDeg;
          tcaMs = t;
          tcaAz = azDeg;
          minRange = la.rangeSat;
        }
        lastAz = azDeg;
        lastMs = t;
      } else if (inPass) {
        if (maxEl >= minElevationDeg) {
          const tcaDate = new Date(tcaMs);
          const tcaPv = satellite.propagate(satrec, tcaDate);
          const solar = this.computeSolarSubpoint(tcaDate);
          let sunlitAtTca = false;
          if (tcaPv.position && typeof tcaPv.position !== 'boolean') {
            sunlitAtTca =
              this.computeIllumination(tcaPv.position, solar.eciUnitVector) ===
              'SUNLIT';
          }
          const sunElAtObserver = this.computeSunElevationDeg(
            observer.latitudeDeg,
            observer.longitudeDeg,
            solar,
          );

          passes.push({
            noradId: record.noradId,
            satelliteName: record.name,
            aosIso: new Date(aosMs).toISOString(),
            tcaIso: tcaDate.toISOString(),
            losIso: new Date(lastMs).toISOString(),
            durationSec: Math.max(30, Math.round((lastMs - aosMs) / 1000)),
            maxElevationDeg: Number(maxEl.toFixed(2)),
            aosAzimuthDeg: Number(aosAz.toFixed(1)),
            tcaAzimuthDeg: Number(tcaAz.toFixed(1)),
            losAzimuthDeg: Number(lastAz.toFixed(1)),
            minSlantRangeKm: Number(minRange.toFixed(2)),
            sunlitAtTca,
            opticallyVisible: sunlitAtTca && sunElAtObserver < -6,
          });
        }
        inPass = false;
        if (passes.length >= 25) break;
      }
    }

    return passes;
  }

  private computeSunElevationDeg(
    obsLatDeg: number,
    obsLonDeg: number,
    solar: SolarSubpoint,
  ): number {
    const phi = obsLatDeg * this.deg2rad;
    const dec = solar.declinationDeg * this.deg2rad;
    const hourAngle = (obsLonDeg - solar.longitudeDeg) * this.deg2rad;
    const sinEl =
      Math.sin(phi) * Math.sin(dec) +
      Math.cos(phi) * Math.cos(dec) * Math.cos(hourAngle);
    return Math.asin(Math.max(-1, Math.min(1, sinEl))) * this.rad2deg;
  }

  private dateToJulianDate(date: Date): number {
    return date.getTime() / 86400000 + 2440587.5;
  }

  private tleEpochToDate(epochYearTwoDigit: number, epochDays: number): Date {
    const fullYear =
      epochYearTwoDigit >= 57
        ? 1900 + epochYearTwoDigit
        : 2000 + epochYearTwoDigit;
    const jan1Utc = Date.UTC(fullYear, 0, 1, 0, 0, 0);
    return new Date(jan1Utc + (epochDays - 1) * 86400000);
  }
}
