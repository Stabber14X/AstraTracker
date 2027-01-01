import { DynamicModule, Module } from '@nestjs/common';
import { ORBITAL_MODULE_OPTIONS } from '../common/constants/tokens';
import { CelesTrakClientService } from './celestrak-client.service';
import { ConjunctionService } from './conjunction.service';
import { OrbitalController } from './orbital.controller';
import { OrbitalModuleOptions, OrbitalService } from './orbital.service';
import { Sgp4PropagatorService } from './sgp4-propagator.service';

/**
 * Dynamic NestJS Module (`OrbitalModule.forRoot`) encapsulating SGP4 Astrodynamics,
 * CelesTrak live TLE ingestion, and Space Situational Awareness conjunction screening.
 */
@Module({})
export class OrbitalModule {
  static forRoot(options: OrbitalModuleOptions): DynamicModule {
    return {
      global: true,
      module: OrbitalModule,
      controllers: [OrbitalController],
      providers: [
        {
          provide: ORBITAL_MODULE_OPTIONS,
          useValue: options,
        },
        Sgp4PropagatorService,
        CelesTrakClientService,
        ConjunctionService,
        OrbitalService,
      ],
      exports: [
        Sgp4PropagatorService,
        CelesTrakClientService,
        ConjunctionService,
        OrbitalService,
      ],
    };
  }
}
