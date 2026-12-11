import { Controller, Get, Header, Param, UseGuards } from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AppUser } from '../auth/users.service.js';
import { TechniciansService } from './technicians.service.js';

/** Ported from the FastAPI backend's `app/api/routes/technician.py` (`technician_router`). */
@Controller('technician/installations')
@UseGuards(RequireLocalUserGuard)
export class TechnicianJobsController {
  constructor(private readonly technicians: TechniciansService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async myJobs(@CurrentUser() user: AppUser) {
    return this.technicians.myAssignedJobs(user.id);
  }

  @Get(':installationId')
  @Header('Cache-Control', 'no-store')
  async myJob(
    @Param('installationId') installationId: string,
    @CurrentUser() user: AppUser,
  ) {
    return this.technicians.myAssignedJob(user.id, installationId);
  }
}
