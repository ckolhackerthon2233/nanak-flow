import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  appointmentListQuerySchema,
  appointmentStatusSchema,
  confirmAppointmentSchema,
  createAppointmentSchema,
  requestAppointmentSchema,
} from '@nanak-flow/shared';
import type { z } from 'zod';
import { type AuthenticatedUser, CurrentUser, RequirePermissions } from '../../common/decorators/index.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { AppointmentsService } from './appointments.service.js';

@ApiTags('appointments')
@ApiCookieAuth('better-auth.session_token')
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  // Patient routes are declared first so "me" is never parsed as an id.

  @Get('me')
  @RequirePermissions('appointment:read_self')
  @ApiOperation({ summary: 'List my appointments (patient portal)' })
  async listMine(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.appointments.listMine(user) };
  }

  @Get('me/directory')
  @RequirePermissions('appointment:request_self')
  @ApiOperation({ summary: 'Departments and doctors I can request (patient portal)' })
  async myDirectory(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.appointments.directory(user) };
  }

  @Post('me')
  @RequirePermissions('appointment:request_self')
  @ApiOperation({ summary: 'Request an appointment (patient portal)' })
  async request(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(requestAppointmentSchema)) body: z.output<typeof requestAppointmentSchema>,
  ) {
    return { data: await this.appointments.request(user, body) };
  }

  @Post('me/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('appointment:request_self')
  @ApiOperation({ summary: 'Cancel one of my upcoming appointments (patient portal)' })
  async cancelMine(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.appointments.cancelMine(user, id) };
  }

  @Get('directory')
  @RequirePermissions('appointment:read')
  @ApiOperation({ summary: 'Departments and active doctors for booking' })
  async directory(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.appointments.directory(user) };
  }

  @Get()
  @RequirePermissions('appointment:read')
  @ApiOperation({ summary: 'Day list / queue. Doctors see only their own appointments.' })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(appointmentListQuerySchema)) query: z.output<typeof appointmentListQuerySchema>,
  ) {
    return { data: await this.appointments.list(user, query) };
  }

  @Post()
  @RequirePermissions('appointment:manage')
  @ApiOperation({ summary: 'Book an appointment' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createAppointmentSchema)) body: z.output<typeof createAppointmentSchema>,
  ) {
    return { data: await this.appointments.create(user, body) };
  }

  @Post(':id/check-in')
  @HttpCode(200)
  @RequirePermissions('appointment:manage')
  @ApiOperation({ summary: 'Check the patient in and open the outpatient encounter' })
  async checkIn(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.appointments.checkIn(user, id) };
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @RequirePermissions('appointment:manage')
  @ApiOperation({ summary: 'Confirm a patient request, optionally moving it' })
  async confirm(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(confirmAppointmentSchema)) body: z.output<typeof confirmAppointmentSchema>,
  ) {
    return { data: await this.appointments.confirm(user, id, body) };
  }

  @Patch(':id/status')
  @RequirePermissions('appointment:manage')
  @ApiOperation({ summary: 'Cancel, mark no-show or complete an appointment' })
  async updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(appointmentStatusSchema)) body: z.output<typeof appointmentStatusSchema>,
  ) {
    return { data: await this.appointments.updateStatus(user, id, body.status) };
  }
}
