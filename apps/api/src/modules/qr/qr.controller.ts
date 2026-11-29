import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { scanQrSchema } from '@nanak-flow/shared';
import type { z } from 'zod';
import { type AuthenticatedUser, CurrentUser, RequirePermissions } from '../../common/decorators/index.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { QrService } from './qr.service.js';

@ApiTags('qr')
@ApiCookieAuth('better-auth.session_token')
@Controller('qr')
export class QrController {
  constructor(private readonly qr: QrService) {}

  @Post('me')
  @HttpCode(200)
  @RequirePermissions('qr:display_self')
  @ApiOperation({ summary: 'Issue a fresh 30-second QR token for the signed-in patient' })
  async issue(@CurrentUser() user: AuthenticatedUser) {
    return { data: await this.qr.issue(user) };
  }

  @Post('scan')
  @HttpCode(200)
  @RequirePermissions('patient_qr:scan')
  @ApiOperation({ summary: 'Redeem a scanned patient QR token and return the role-filtered view' })
  async scan(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(scanQrSchema)) body: z.output<typeof scanQrSchema>,
  ) {
    return { data: await this.qr.scan(user, body.payload) };
  }
}
