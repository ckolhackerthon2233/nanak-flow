import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { addClinicalNoteSchema, addDiagnosisSchema, startEncounterSchema } from '@nanak-flow/shared';
import type { z } from 'zod';
import { type AuthenticatedUser, CurrentUser, RequirePermissions } from '../../common/decorators/index.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { EncountersService } from './encounters.service.js';

@ApiTags('encounters')
@ApiCookieAuth('better-auth.session_token')
@Controller('encounters')
export class EncountersController {
  constructor(private readonly encounters: EncountersService) {}

  @Get('me')
  @RequirePermissions('medical_record:read_self')
  @ApiOperation({ summary: 'My visits, diagnoses and notes (patient portal)' })
  async listMine(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.encounters.listMine(user) };
  }

  @Get('active')
  @RequirePermissions('medical_record:read')
  @ApiOperation({ summary: 'Open encounters for my worklist' })
  async listActive(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.encounters.listActive(user) };
  }

  @Get('patient/:patientId')
  @RequirePermissions('medical_record:read')
  @ApiOperation({ summary: 'Encounter history for a patient in my care' })
  async listForPatient(
    @CurrentUser() user: AuthenticatedUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ) {
    return { data: await this.encounters.listForPatient(user, patientId) };
  }

  @Get(':id')
  @RequirePermissions('medical_record:read')
  @ApiOperation({ summary: 'Encounter detail with diagnoses, notes and vitals' })
  async getDetail(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.encounters.getDetail(user, id) };
  }

  @Post()
  @RequirePermissions('medical_record:write')
  @ApiOperation({ summary: 'Open an encounter for a patient in my care' })
  async start(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(startEncounterSchema)) body: z.output<typeof startEncounterSchema>,
  ) {
    return { data: await this.encounters.start(user, body) };
  }

  @Post(':id/begin')
  @HttpCode(200)
  @RequirePermissions('medical_record:write')
  @ApiOperation({ summary: 'Call the checked-in patient in' })
  async begin(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.encounters.begin(user, id) };
  }

  @Post(':id/complete')
  @HttpCode(200)
  @RequirePermissions('medical_record:write')
  @ApiOperation({ summary: 'Complete the encounter' })
  async complete(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.encounters.complete(user, id) };
  }

  @Post(':id/diagnoses')
  @RequirePermissions('medical_record:write')
  @ApiOperation({ summary: 'Record a diagnosis (ICD-10)' })
  async addDiagnosis(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(addDiagnosisSchema)) body: z.output<typeof addDiagnosisSchema>,
  ) {
    return { data: await this.encounters.addDiagnosis(user, id, body) };
  }

  @Post(':id/notes')
  @RequirePermissions('medical_record:write')
  @ApiOperation({ summary: 'Add a signed clinical note' })
  async addNote(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(addClinicalNoteSchema)) body: z.output<typeof addClinicalNoteSchema>,
  ) {
    return { data: await this.encounters.addNote(user, id, body) };
  }
}
