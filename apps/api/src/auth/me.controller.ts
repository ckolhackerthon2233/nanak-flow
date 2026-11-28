import { Controller, Get } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROLE_PERMISSIONS } from '@nanak-flow/shared';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';

@ApiTags('auth')
@ApiCookieAuth('better-auth.session_token')
@Controller('me')
export class MeController {
  constructor(private readonly prisma: PrismaService) {}

  /** The signed-in user, their role, hospital and permissions. No clinical data. */
  @Get()
  @ApiOperation({ summary: 'Current user, role, hospital and permissions' })
  async me(@CurrentUser() current: AuthenticatedUser) {
    const [user, hospital] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: current.id },
        select: { id: true, name: true, email: true },
      }),
      current.hospitalId
        ? this.prisma.hospital.findUnique({
            where: { id: current.hospitalId },
            select: { id: true, name: true, code: true },
          })
        : Promise.resolve(null),
    ]);

    return {
      data: {
        user: user ?? { id: current.id, name: '', email: current.email },
        role: current.role,
        hospital,
        patientId: current.patientId,
        permissions: ROLE_PERMISSIONS[current.role],
      },
    };
  }
}
