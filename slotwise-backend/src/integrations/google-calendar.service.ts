import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  createGoogleCalendarClient,
  createGoogleOAuth2,
} from '../common/google-apis';
import { PrismaService } from '../prisma/prisma.service';
import {
  connectionCreate,
  connectionOwnerFilter,
  connectionWhere,
} from './calendar-connection.util';
import {
  type CalendarOwner,
  signCalendarOAuthState,
  verifyCalendarOAuthState,
} from './google-oauth-state';

const SCOPES = [
  // Full calendar access so we can list all calendars + push Slotwise bookings
  'https://www.googleapis.com/auth/calendar',
];

@Injectable()
export class GoogleCalendarService {
  private readonly logger = new Logger(GoogleCalendarService.name);

  constructor(private prisma: PrismaService) {}

  isConfigured(): boolean {
    return Boolean(
      process.env.GOOGLE_CLIENT_ID &&
        process.env.GOOGLE_CLIENT_SECRET &&
        process.env.GOOGLE_REDIRECT_URI,
    );
  }

  private createOAuthClient() {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri = process.env.GOOGLE_REDIRECT_URI;
    if (!clientId || !clientSecret || !redirectUri) {
      throw new BadRequestException('Google Calendar is not configured on the server');
    }
    return createGoogleOAuth2(clientId, clientSecret, redirectUri);
  }

  getConnectUrl(owner: CalendarOwner): string {
    const client = this.createOAuthClient();
    return client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: SCOPES,
      state: signCalendarOAuthState(owner),
    });
  }

  async handleCallback(code: string, state: string): Promise<CalendarOwner> {
    const owner = verifyCalendarOAuthState(state);
    const client = this.createOAuthClient();
    const { tokens } = await client.getToken(code);
    if (!tokens.access_token || !tokens.refresh_token) {
      throw new BadRequestException(
        'Google did not return tokens. Try disconnecting the app in your Google account and connect again.',
      );
    }
    const expiresAt = tokens.expiry_date
      ? new Date(tokens.expiry_date)
      : new Date(Date.now() + 3600 * 1000);

    await this.prisma.providerCalendarConnection.upsert({
      where: connectionWhere(owner, 'google'),
      create: connectionCreate(owner, 'google', {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        expiresAt,
        calendarId: 'primary',
      }),
      update: {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        expiresAt,
        calendarType: 'google',
      },
    });

    return owner;
  }

  async getConnectionStatus(owner: CalendarOwner) {
    const row = await this.prisma.providerCalendarConnection.findUnique({
      where: connectionWhere(owner, 'google'),
    });
    const connected = Boolean(row);
    return {
      connected,
      calendarType: connected ? row!.calendarType : null,
      connectedAt: connected ? row!.connectedAt : null,
    };
  }

  async disconnect(owner: CalendarOwner) {
    await this.prisma.providerCalendarConnection.deleteMany({
      where: { ...connectionOwnerFilter(owner), calendarType: 'google' },
    });
    return { disconnected: true };
  }

  private async getAuthedClient(owner: CalendarOwner) {
    const conn = await this.prisma.providerCalendarConnection.findUnique({
      where: connectionWhere(owner, 'google'),
    });
    if (!conn) return null;

    const client = this.createOAuthClient();
    client.setCredentials({
      access_token: conn.accessToken,
      refresh_token: conn.refreshToken,
      expiry_date: conn.expiresAt.getTime(),
    });

    client.on('tokens', async (tokens: {
      access_token?: string | null;
      refresh_token?: string | null;
      expiry_date?: number | null;
    }) => {
      if (!tokens.access_token) return;
      try {
        await this.prisma.providerCalendarConnection.update({
          where: { id: conn.id },
          data: {
            accessToken: tokens.access_token,
            ...(tokens.refresh_token ? { refreshToken: tokens.refresh_token } : {}),
            expiresAt: tokens.expiry_date
              ? new Date(tokens.expiry_date)
              : new Date(Date.now() + 3600 * 1000),
          },
        });
      } catch (e) {
        this.logger.warn(
          `Failed to persist refreshed Google tokens for ${owner.kind} ${owner.id}`,
          e,
        );
      }
    });

    return { client, calendarId: conn.calendarId };
  }

  async upsertAppointmentEvent(appointmentId: string): Promise<void> {
    if (!this.isConfigured()) return;

    const appt = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        service: true,
        provider: true,
        customer: true,
        location: true,
      },
    });
    if (!appt || appt.status === 'cancelled') return;

    const authed = await this.getAuthedClient({ kind: 'provider', id: appt.providerId });
    if (!authed) return;

    const calendar = createGoogleCalendarClient(authed.client);
    const summary = `${appt.service.name} — ${appt.customer.name}`;
    const description = [
      `Customer: ${appt.customer.name}`,
      `Email: ${appt.customer.email}`,
      appt.notes ? `Notes: ${appt.notes}` : null,
      `Manage: ${process.env.WEB_URL ?? 'http://localhost:3002'}/manage/${appt.manageToken}`,
    ]
      .filter(Boolean)
      .join('\n');

    const eventBody = {
      summary,
      description,
      start: {
        dateTime: appt.startUtc.toISOString(),
        timeZone: appt.location.timezone,
      },
      end: {
        dateTime: appt.endUtc.toISOString(),
        timeZone: appt.location.timezone,
      },
    };

    try {
      if (appt.googleCalendarEventId) {
        await calendar.events.update({
          calendarId: authed.calendarId,
          eventId: appt.googleCalendarEventId,
          requestBody: eventBody,
        });
        return;
      }

      const created = await calendar.events.insert({
        calendarId: authed.calendarId,
        requestBody: eventBody,
      });

      if (created.data.id) {
        await this.prisma.appointment.update({
          where: { id: appt.id },
          data: { googleCalendarEventId: created.data.id },
        });
      }
    } catch (e) {
      this.logger.warn(`Google Calendar upsert failed for appointment ${appointmentId}`, e);
    }
  }

  async deleteAppointmentEvent(appointmentId: string): Promise<void> {
    if (!this.isConfigured()) return;

    const appt = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
    });
    if (!appt?.googleCalendarEventId) return;

    const authed = await this.getAuthedClient({ kind: 'provider', id: appt.providerId });
    if (!authed) return;

    const calendar = createGoogleCalendarClient(authed.client);
    try {
      await calendar.events.delete({
        calendarId: authed.calendarId,
        eventId: appt.googleCalendarEventId,
      });
    } catch (e) {
      this.logger.warn(`Google Calendar delete failed for appointment ${appointmentId}`, e);
    }

    await this.prisma.appointment.update({
      where: { id: appointmentId },
      data: { googleCalendarEventId: null },
    });
  }

  async listEvents(
    owner: CalendarOwner,
    fromIso: string,
    toIso: string,
  ): Promise<Array<{ id: string; startUtc: string; endUtc: string; title: string }>> {
    if (!this.isConfigured()) return [];
    const authed = await this.getAuthedClient(owner);
    if (!authed) return [];

    const calendar = createGoogleCalendarClient(authed.client);
    try {
      const calendarIds = new Set<string>([authed.calendarId || 'primary']);
      try {
        let calPageToken: string | undefined;
        do {
          const listedCals = await calendar.calendarList.list({
            maxResults: 250,
            pageToken: calPageToken,
          });
          for (const c of listedCals.data.items ?? []) {
            if (!c.id || c.accessRole === 'none') continue;
            calendarIds.add(c.id);
          }
          calPageToken = listedCals.data.nextPageToken ?? undefined;
        } while (calPageToken);
      } catch (e) {
        this.logger.warn(
          `Google calendarList failed for ${owner.kind} ${owner.id} (Disconnect + Connect Google again for full access)`,
          e,
        );
      }

      const out: Array<{ id: string; startUtc: string; endUtc: string; title: string }> = [];
      const seen = new Set<string>();

      for (const calendarId of calendarIds) {
        try {
          let pageToken: string | undefined;
          do {
            const listed = await calendar.events.list({
              calendarId,
              timeMin: fromIso,
              timeMax: toIso,
              singleEvents: true,
              orderBy: 'startTime',
              maxResults: 250,
              pageToken,
            });

            for (const ev of listed.data.items ?? []) {
              if (!ev.id || ev.status === 'cancelled') continue;
              if (seen.has(ev.id)) continue;
              const startRaw = ev.start?.dateTime ?? ev.start?.date;
              const endRaw = ev.end?.dateTime ?? ev.end?.date;
              if (!startRaw || !endRaw) continue;
              const startUtc = startRaw.includes('T')
                ? new Date(startRaw).toISOString()
                : new Date(`${startRaw}T00:00:00.000Z`).toISOString();
              const endUtc = endRaw.includes('T')
                ? new Date(endRaw).toISOString()
                : new Date(`${endRaw}T00:00:00.000Z`).toISOString();
              seen.add(ev.id);
              out.push({
                id: ev.id,
                startUtc,
                endUtc,
                title: (ev.summary ?? '').trim() || 'Google event',
              });
            }
            pageToken = listed.data.nextPageToken ?? undefined;
          } while (pageToken);
        } catch (e) {
          this.logger.warn(`Google events.list failed for calendar ${calendarId}`, e);
        }
      }

      return out;
    } catch (e) {
      this.logger.warn(`Google Calendar list failed for ${owner.kind} ${owner.id}`, e);
      return [];
    }
  }
}
