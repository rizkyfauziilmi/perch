import { Module } from '@nestjs/common';
import { DrizzleModule } from '@nestjs/drizzle';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { openDatabase } from './db/database.js';
import { HealthController } from './health.controller.js';

@Module({
  imports: [
    DrizzleModule.forRootAsync({
      useFactory: () => ({ db: openDatabase() }),
    }),
  ],
  controllers: [AppController, HealthController],
  providers: [AppService],
})
export class AppModule {}
