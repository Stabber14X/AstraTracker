import { Global, Module } from '@nestjs/common';
import { SqliteStorageService } from './sqlite-storage.service';

@Global()
@Module({
  providers: [SqliteStorageService],
  exports: [SqliteStorageService],
})
export class StorageModule {}
