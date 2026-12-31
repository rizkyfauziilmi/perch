import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  monitorInputSchema,
  monitorUpdateSchema,
  type Monitor,
  type MonitorDetail,
  type MonitorInput,
  type MonitorUpdateInput,
} from '@perch/shared';
import { z } from 'zod';
import { MonitorsService } from './monitors.service.js';

const monitorIdSchema = z.coerce.number().int().positive();

@Controller('monitors')
export class MonitorsController {
  constructor(private readonly monitorsService: MonitorsService) {}

  @Get()
  list(): Monitor[] {
    return this.monitorsService.list();
  }

  @Post()
  create(@Body({ schema: monitorInputSchema }) body: MonitorInput): Monitor {
    return this.monitorsService.create(body);
  }

  @Get(':id')
  get(
    @Param('id', { schema: monitorIdSchema }) id: number,
  ): MonitorDetail {
    return this.monitorsService.get(id);
  }

  @Patch(':id')
  update(
    @Param('id', { schema: monitorIdSchema }) id: number,
    @Body({ schema: monitorUpdateSchema }) body: MonitorUpdateInput,
  ): Monitor {
    return this.monitorsService.update(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', { schema: monitorIdSchema }) id: number): void {
    this.monitorsService.remove(id);
  }
}
