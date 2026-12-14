import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleCalendarService } from './google-calendar.service';
import type { CalendarOwner } from './google-oauth-state';
import { MicrosoftCalendarService } from './microsoft-calendar.service';

@Injectable()
export class CalendarSyncService {
  private readonly logger = new Logger(CalendarSyncService.name);

  constructor(
    private prisma: PrismaService,
    private google: GoogleCalendarService,
    private microsoft: MicrosoftCalendarService,
  ) {}

  async syncToGoogle(appointmentId: string): Promise<{ synced: boolean }> {
    if (!this.google.isConfigured()) {
      this.logger.warn('Google Calendar sync skipped: missing GOOGLE_CLIENT_ID');
      return { synced: false };
    }
    await this.google.upsertAppointmentEvent(appointmentId);
    return { synced: true };
  }

  /** 404 unless the appointment is in the caller's org; providers only their own. */
  async assertCanSyncAppointment(
    user: { role: string; orgId: string; providerId?: string | null },
    appointmentId: string,
  ) {
    const appt = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, organizationId: user.orgId },
      select: { providerId: true },
    });
    if (!appt) throw new NotFoundException('Appointment not found');
    if (user.role === 'provider' && appt.providerId !== user.providerId) {
      throw new ForbiddenException('You can only sync your own appointments');
    }
  }


  async syncToMicrosoft(appointmentId: string): Promise<{ synced: boolean }> {
    if (!this.microsoft.isConfigured()) {
      this.logger.warn('Microsoft Calendar sync skipped: missing MS_CLIENT_ID');
      return { synced: false };
    }
    await this.microsoft.upsertAppointmentEvent(appointmentId);
    return { synced: true };
  }

  private async connectedTypes(
    appointmentId: string,
  ): Promise<Array<'google' | 'microsoft'>> {
    const appt = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      select: { providerId: true },
    });
    if (!appt) return [];
    const rows = await this.prisma.providerCalendarConnection.findMany({
      where: { providerId: appt.providerId },
      select: { calendarType: true },
    });
    const types: Array<'google' | 'microsoft'> = [];
    for (const row of rows) {
      if (row.calendarType === 'microsoft') types.push('microsoft');
      if (row.calendarType === 'google') types.push('google');
    }
    return types;
  }

  async onAppointmentBooked(appointmentId: string): Promise<void> {
    void this.syncForAppointment(appointmentId, 'booked');
  }

  async onAppointmentUpdated(appointmentId: string): Promise<void> {
    void this.syncForAppointment(appointmentId, 'updated');
  }

  async onAppointmentCancelled(appointmentId: string): Promise<void> {
    void this.deleteForAppointment(appointmentId);
  }

  private syncForAppointment(appointmentId: string, reason: string): void {
    void (async () => {
      try {
        const types = await this.connectedTypes(appointmentId);
        await Promise.all(
          types.map(async (type) => {
            if (type === 'microsoft') await this.syncToMicrosoft(appointmentId);
            else await this.syncToGoogle(appointmentId);
          }),
        );
      } catch (e) {
        this.logger.warn(`Calendar sync after ${reason} failed for ${appointmentId}`, e);
      }
    })();
  }

  private deleteForAppointment(appointmentId: string): void {
    void (async () => {
      try {
        const types = await this.connectedTypes(appointmentId);
        await Promise.all(
          types.map(async (type) => {
            if (type === 'microsoft') {
              await this.microsoft.deleteAppointmentEvent(appointmentId);
            } else {
              await this.google.deleteAppointmentEvent(appointmentId);
            }
          }),
        );
      } catch (e) {
        this.logger.warn(`Calendar delete after cancel failed for ${appointmentId}`, e);
      }
    })();
  }

  /** Read-only overlay events for the owner calendar UI. */
  async listExternalOverlay(
    owner: CalendarOwner,
    fromDate: string,
    toDate: string,
  ): Promise<
    Array<{
      id: string;
      source: 'google' | 'microsoft';
      startUtc: string;
      endUtc: string;
      title: string;
      readOnly: true;
    }>
  > {
    // Pad range so timezone edges (e.g. Asia/Dubai, Asia/Karachi) are not clipped
    const from = new Date(`${fromDate}T00:00:00.000Z`);
    from.setUTCDate(from.getUTCDate() - 1);
    const to = new Date(`${toDate}T23:59:59.999Z`);
    to.setUTCDate(to.getUTCDate() + 1);
    const fromIso = from.toISOString();
    const toIso = to.toISOString();

    const [googleEvents, microsoftEvents, synced] = await Promise.all([
      this.google.listEvents(owner, fromIso, toIso),
      this.microsoft.listEvents(owner, fromIso, toIso),
      owner.kind === 'provider'
        ? this.prisma.appointment.findMany({
            where: {
              providerId: owner.id,
              startUtc: { lte: new Date(toIso) },
              endUtc: { gte: new Date(fromIso) },
              OR: [
                { googleCalendarEventId: { not: null } },
                { microsoftCalendarEventId: { not: null } },
              ],
            },
            select: { googleCalendarEventId: true, microsoftCalendarEventId: true },
          })
        : Promise.resolve([] as Array<{
            googleCalendarEventId: string | null;
            microsoftCalendarEventId: string | null;
          }>),
    ]);

    const syncedGoogle = new Set(
      synced.map((r) => r.googleCalendarEventId).filter((id): id is string => Boolean(id)),
    );
    const syncedMicrosoft = new Set(
      synced.map((r) => r.microsoftCalendarEventId).filter((id): id is string => Boolean(id)),
    );

    return [
      ...googleEvents
        .filter((e) => !syncedGoogle.has(e.id))
        .map((e) => ({
          id: `google:${e.id}`,
          source: 'google' as const,
          startUtc: e.startUtc,
          endUtc: e.endUtc,
          title: e.title,
          readOnly: true as const,
        })),
      ...microsoftEvents
        .filter((e) => !syncedMicrosoft.has(e.id))
        .map((e) => ({
          id: `microsoft:${e.id}`,
          source: 'microsoft' as const,
          startUtc: e.startUtc,
          endUtc: e.endUtc,
          title: e.title,
          readOnly: true as const,
        })),
    ];
  }
}
