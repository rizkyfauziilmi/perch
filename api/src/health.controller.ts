import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { sql } from 'drizzle-orm';
import { Public } from './auth/public.decorator.js';
import type { Database } from './db/database.js';

@Controller('api/health')
export class HealthController {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  @Public()
  @Get()
  getHealth(): { status: 'ok' } {
    try {
      this.db.get(sql`select 1`);
    } catch {
      throw new ServiceUnavailableException({ status: 'error' });
    }
    return { status: 'ok' };
  }
}
