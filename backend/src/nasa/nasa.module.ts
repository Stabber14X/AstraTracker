import { Module } from '@nestjs/common';
import { NasaController } from './nasa.controller';
import { NasaService } from './nasa.service';

@Module({
  controllers: [NasaController],
  providers: [NasaService],
  exports: [NasaService],
})
export class NasaModule {}
