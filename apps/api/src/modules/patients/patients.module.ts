import { Module } from '@nestjs/common';
import { ActivationController, PatientsController } from './patients.controller.js';
import { InvitationsService } from './invitations.service.js';
import { PatientsService } from './patients.service.js';

@Module({
  controllers: [PatientsController, ActivationController],
  providers: [PatientsService, InvitationsService],
  exports: [PatientsService, InvitationsService],
})
export class PatientsModule {}
