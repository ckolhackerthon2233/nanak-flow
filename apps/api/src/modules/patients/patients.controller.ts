import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  activateAccountSchema,
  patientSearchQuerySchema,
  registerPatientSchema,
  type RegisterPatient,
  updateMyProfileSchema,
  type UpdateMyProfile,
} from '@nanak-flow/shared';
import { z } from 'zod';
import {
  type AuthenticatedUser,
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../common/decorators/index.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { InvitationsService } from './invitations.service.js';
import { PatientsService } from './patients.service.js';

@ApiTags('patients')
@ApiCookieAuth('better-auth.session_token')
@Controller('patients')
export class PatientsController {
  constructor(
    private readonly patients: PatientsService,
    private readonly invitations: InvitationsService,
  ) {}

  @Post()
  @RequirePermissions('patient:create')
  @ApiOperation({ summary: 'Register a patient, assign an MRN and optionally send a portal invitation' })
  async register(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(registerPatientSchema)) body: RegisterPatient,
  ) {
    return { data: await this.patients.register(user, body) };
  }

  @Get()
  @RequirePermissions('patient:read')
  @ApiOperation({ summary: 'Search patients in the caller hospital (care-scoped for clinicians)' })
  async search(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(patientSearchQuerySchema)) query: z.output<typeof patientSearchQuerySchema>,
  ) {
    return { data: await this.patients.search(user, query) };
  }

  // Declared before ':id' so "me" is never parsed as a patient id.
  @Get('me')
  @RequirePermissions('patient:read_self')
  @ApiOperation({ summary: "The signed-in patient's own details and whether they are complete" })
  async me(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.patients.getSelf(user) };
  }

  @Patch('me')
  @RequirePermissions('patient:update_self')
  @ApiOperation({ summary: 'Patient keys in their contact details and emergency contact' })
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateMyProfileSchema)) body: UpdateMyProfile,
  ) {
    return { data: await this.patients.updateSelf(user, body) };
  }

  @Get(':id')
  @RequirePermissions('patient:read')
  @ApiOperation({ summary: 'Patient demographics, allergies and portal status' })
  async detail(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.patients.getDetail(user, id) };
  }

  @Post(':id/invitations')
  @RequirePermissions('invitation:send')
  @ApiOperation({ summary: 'Send (or resend) the patient-portal activation email' })
  async invite(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.invitations.send(user, id) };
  }
}

const tokenQuerySchema = z.object({ token: z.string().min(20).max(256) });

/** Public endpoints used by the /activate page. The token is the only credential. */
@ApiTags('auth')
@Controller('activation')
export class ActivationController {
  constructor(private readonly invitations: InvitationsService) {}

  @Public()
  @Post('preview')
  @HttpCode(200)
  @ApiOperation({ summary: 'Check an activation token before showing the password form' })
  async preview(@Body(new ZodValidationPipe(tokenQuerySchema)) body: { token: string }) {
    return { data: await this.invitations.preview(body.token) };
  }

  @Public()
  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'Activate a patient-portal account with the emailed token' })
  async activate(
    @Body(new ZodValidationPipe(activateAccountSchema)) body: z.output<typeof activateAccountSchema>,
  ) {
    return { data: await this.invitations.activate(body.token, body.password) };
  }
}
