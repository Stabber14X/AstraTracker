import { Sgp4PropagatorService } from './sgp4-propagator.service';
import { CelesTrakClientService } from './celestrak-client.service';
import { NasaService } from '../nasa/nasa.service';
import { NoradIdPipe } from '../common/pipes/norad-id.pipe';
import { BadRequestException } from '@nestjs/common';

describe('AstraTracker Scientific & NestJS Pipeline Unit Tests', () => {
  const propagator = new Sgp4PropagatorService();
  const celestrak = new CelesTrakClientService();

  it('propagates ISS TLE using SGP4 to valid LEO geodetic and ECI coordinates', () => {
    const iss = celestrak
      .getCuratedFallbackTles()
      .find((s) => s.noradId === 25544)!;
    expect(iss).toBeDefined();

    const now = new Date('2027-01-01T12:00:00Z');
    const ep = propagator.propagateSatellite(iss, now, {
      latitudeDeg: 35.4267,
      longitudeDeg: -116.89,
      altitudeKm: 1.031,
    });

    expect(ep).not.toBeNull();
    expect(ep!.geodetic.latitudeDeg).toBeGreaterThanOrEqual(-55);
    expect(ep!.geodetic.latitudeDeg).toBeLessThanOrEqual(55);
    expect(ep!.geodetic.altitudeKm).toBeGreaterThan(300);
    expect(ep!.geodetic.altitudeKm).toBeLessThan(500);
    expect(ep!.speedKmS).toBeGreaterThan(7.0);
    expect(ep!.speedKmS).toBeLessThan(8.2);
    expect(ep!.elements.orbitRegime).toBe('LEO');
    expect(ep!.elements.orbitalPeriodMin).toBeGreaterThan(88);
    expect(ep!.elements.orbitalPeriodMin).toBeLessThan(98);
    expect(ep!.lookAngles).toBeDefined();
    expect(ep!.lookAngles!.slantRangeKm).toBeGreaterThan(300);
  });

  it('computes continuous ground track points and upcoming passes', () => {
    const iss = celestrak.getCuratedFallbackTles()[0];
    const track = propagator.computeGroundTrack(
      iss,
      new Date('2027-01-01T12:00:00Z'),
      15,
      90,
      60,
    );
    expect(track.length).toBeGreaterThan(90);

    const passes = propagator.predictPasses(
      iss,
      { latitudeDeg: 35.4267, longitudeDeg: -116.89, altitudeKm: 1.031 },
      24,
      5,
    );
    expect(Array.isArray(passes)).toBe(true);
    expect(passes.length).toBeGreaterThan(0);
    expect(passes[0].maxElevationDeg).toBeGreaterThanOrEqual(5);
  });

  it('validates NORAD Catalog Numbers with custom NoradIdPipe', () => {
    const pipe = new NoradIdPipe();
    expect(pipe.transform('25544')).toBe(25544);
    expect(() => pipe.transform('ISS-INVALID')).toThrow(BadRequestException);
    expect(() => pipe.transform('-10')).toThrow(BadRequestException);
  });

  it('computes realistic asteroid kinetic energy in Megatons TNT', () => {
    const nasa = new NasaService(
      { get: () => 'DEMO_KEY' } as any,
      { emit: jest.fn() } as any,
      { recordHook: jest.fn() } as any,
    );
    // ~140m stony asteroid at 18 km/s -> ~100-200 MT TNT
    const physics = nasa.computeAsteroidPhysics(140, 18, 5, true);
    expect(physics.kineticEnergyMegatonsTnt).toBeGreaterThan(50);
    expect(physics.kineticEnergyMegatonsTnt).toBeLessThan(400);
    expect(physics.hazardIndexScore).toBeGreaterThan(40);
  });
});
