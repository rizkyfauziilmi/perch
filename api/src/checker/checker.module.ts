import { HttpClientModule } from '@nestjs/http-client';
import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AlertModule } from '../alerts/alert.module.js';
import { CheckerService } from './checker.service.js';
import { CHECK_TIMEOUT_MS } from './constants.js';
import { SchedulerService } from './scheduler.service.js';

@Module({
  imports: [
    AlertModule,
    ScheduleModule.forRoot(),
    HttpClientModule.register({
      timeout: CHECK_TIMEOUT_MS,
      retry: false,
      throwOnHttpError: false,
      redirect: 'follow',
    }),
  ],
  providers: [CheckerService, SchedulerService],
})
export class CheckerModule {}
