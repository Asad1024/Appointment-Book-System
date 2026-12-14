import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@pkg/shared-types';
import type { Response } from 'express';
import { CalendarSyncService } from './calendar-sync.service';
import { GoogleCalendarService } from './google-calendar.service';
import type { CalendarOwner } from './google-oauth-state';
import { MicrosoftCalendarService } from './microsoft-calendar.service';
import { MessagingService } from './messaging.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Public } from '../auth/public.decorator';

type AuthUser = {
  id: string;
  role: string;
  orgId: string;
  providerId?: string | null;
};

const CALENDAR_ROLES = [
  UserRole.PROVIDER,
  UserRole.ORG_ADMIN,
  UserRole.SUPER_ADMIN,
  UserRole.LOCATION_MANAGER,
];

@ApiTags('integrations')
@Controller('integrations')
export class IntegrationsController {
  constructor(
    private calendar: CalendarSyncService,
    private google: GoogleCalendarService,
    private microsoft: MicrosoftCalendarService,
    private messaging: MessagingService,
  ) {}

  private resolveCalendarOwner(user: AuthUser): CalendarOwner {
    if (user.role === UserRole.PROVIDER) {
      if (!user.providerId) {
        throw new ForbiddenException('No provider profile linked to this account');
      }
      return { kind: 'provider', id: user.providerId };
    }
    if (
      user.role === UserRole.ORG_ADMIN ||
      user.role === UserRole.LOCATION_MANAGER ||
      user.role === UserRole.SUPER_ADMIN
    ) {
      return { kind: 'user', id: user.id };
    }
    throw new ForbiddenException('Calendar integration is not available for this role');
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...CALENDAR_ROLES)
  @Get('google/status')
  googleStatus(@Req() req: { user: AuthUser }) {
    const owner = this.resolveCalendarOwner(req.user);
    return this.google.getConnectionStatus(owner);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...CALENDAR_ROLES)
  @Get('google/connect')
  googleConnect(@Req() req: { user: AuthUser }) {
    const owner = this.resolveCalendarOwner(req.user);
    return { url: this.google.getConnectUrl(owner) };
  }

  @Public()
  @Get('google/callback')
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response,
  ) {
    const webUrl = process.env.WEB_URL ?? 'http://localhost:3002';
    const fallbackPath = '/provider/integrations';
    if (error || !code || !state) {
      return res.redirect(`${webUrl}${fallbackPath}?calendar=error`);
    }
    try {
      const owner = await this.google.handleCallback(code, state);
      const path = owner.kind === 'user' ? '/admin/integrations' : '/provider/integrations';
      return res.redirect(`${webUrl}${path}?calendar=connected`);
    } catch {
      return res.redirect(`${webUrl}${fallbackPath}?calendar=error`);
    }
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...CALENDAR_ROLES)
  @Delete('google/disconnect')
  googleDisconnect(@Req() req: { user: AuthUser }) {
    const owner = this.resolveCalendarOwner(req.user);
    return this.google.disconnect(owner);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...CALENDAR_ROLES)
  @Get('microsoft/status')
  microsoftStatus(@Req() req: { user: AuthUser }) {
    const owner = this.resolveCalendarOwner(req.user);
    return this.microsoft.getConnectionStatus(owner);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...CALENDAR_ROLES)
  @Get('microsoft/connect')
  microsoftConnect(@Req() req: { user: AuthUser }) {
    const owner = this.resolveCalendarOwner(req.user);
    return { url: this.microsoft.getConnectUrl(owner) };
  }

  @Public()
  @Get('microsoft/callback')
  async microsoftCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response,
  ) {
    const webUrl = process.env.WEB_URL ?? 'http://localhost:3002';
    const fallbackPath = '/provider/integrations';
    if (error || !code || !state) {
      return res.redirect(`${webUrl}${fallbackPath}?ms_calendar=error`);
    }
    try {
      const owner = await this.microsoft.handleCallback(code, state);
      const path = owner.kind === 'user' ? '/admin/integrations' : '/provider/integrations';
      return res.redirect(`${webUrl}${path}?ms_calendar=connected`);
    } catch {
      return res.redirect(`${webUrl}${fallbackPath}?ms_calendar=error`);
    }
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...CALENDAR_ROLES)
  @Delete('microsoft/disconnect')
  microsoftDisconnect(@Req() req: { user: AuthUser }) {
    const owner = this.resolveCalendarOwner(req.user);
    return this.microsoft.disconnect(owner);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...CALENDAR_ROLES)
  @Get('calendar/external-events')
  externalEvents(
    @Req() req: { user: AuthUser },
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    const owner = this.resolveCalendarOwner(req.user);
    if (!from || !to) {
      return { data: [] };
    }
    return this.calendar.listExternalOverlay(owner, from, to).then((data) => ({ data }));
  }

  @Public()
  @Post('unipile/notify')
  unipileNotify(
    @Body()
    body: Record<string, unknown>,
    @Query('org_sig') orgSignature?: string,
  ) {
    return this.messaging.handleUnipileNotify(body, orgSignature);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ORG_ADMIN, UserRole.SUPER_ADMIN, ...CALENDAR_ROLES)
  @Post('calendar/sync')
  async sync(
    @Req() req: { user: AuthUser },
    @Body() body: { appointmentId: string; provider: 'google' | 'microsoft' },
  ) {
    // Only appointments in the caller's organization (and, for providers, their own).
    await this.calendar.assertCanSyncAppointment(req.user, body.appointmentId);
    if (body.provider === 'google') {
      return this.calendar.syncToGoogle(body.appointmentId);
    }
    return this.calendar.syncToMicrosoft(body.appointmentId);
  }
}
