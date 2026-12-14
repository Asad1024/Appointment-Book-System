import { BadRequestException, Injectable, Logger } from '@nestjs/common';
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

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0';
const AUTH_BASE = 'https://login.microsoftonline.com';
const SCOPES = ['offline_access', 'Calendars.ReadWrite', 'User.Read'].join(' ');

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
};

@Injectable()
export class MicrosoftCalendarService {
  private readonly logger = new Logger(MicrosoftCalendarService.name);

  constructor(private prisma: PrismaService) {}

  isConfigured(): boolean {
    return Boolean(
      process.env.MS_CLIENT_ID &&
        process.env.MS_CLIENT_SECRET &&
        process.env.MS_REDIRECT_URI,
    );
  }

  private tenant(): string {
    return process.env.MS_TENANT?.trim() || 'common';
  }

  private requireConfig() {
    const clientId = process.env.MS_CLIENT_ID;
    const clientSecret = process.env.MS_CLIENT_SECRET;
    const redirectUri = process.env.MS_REDIRECT_URI;
    if (!clientId || !clientSecret || !redirectUri) {
      throw new BadRequestException('Microsoft Outlook Calendar is not configured on the server');
    }
    return { clientId, clientSecret, redirectUri };
  }

  getConnectUrl(owner: CalendarOwner): string {
    const { clientId, redirectUri } = this.requireConfig();
    const params = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      redirect_uri: redirectUri,
      response_mode: 'query',
      scope: SCOPES,
      state: signCalendarOAuthState(owner),
      prompt: 'consent',
    });
    return `${AUTH_BASE}/${this.tenant()}/oauth2/v2.0/authorize?${params.toString()}`;
  }

  async handleCallback(code: string, state: string): Promise<CalendarOwner> {
    const owner = verifyCalendarOAuthState(state);
    const tokens = await this.exchangeCode(code);
    if (!tokens.access_token || !tokens.refresh_token) {
      throw new BadRequestException(
        'Microsoft did not return tokens. Remove Slotwise from your Microsoft account permissions and connect again.',
      );
    }
    const expiresAt = new Date(Date.now() + (tokens.expires_in ?? 3600) * 1000);

    await this.prisma.providerCalendarConnection.upsert({
      where: connectionWhere(owner, 'microsoft'),
      create: connectionCreate(owner, 'microsoft', {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        expiresAt,
        calendarId: 'primary',
      }),
      update: {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        expiresAt,
        calendarType: 'microsoft',
      },
    });

    return owner;
  }

  async getConnectionStatus(owner: CalendarOwner) {
    const row = await this.prisma.providerCalendarConnection.findUnique({
      where: connectionWhere(owner, 'microsoft'),
    });
    const connected = Boolean(row);
    return {
      connected,
      calendarType: connected ? 'microsoft' : null,
      connectedAt: connected ? row!.connectedAt : null,
    };
  }

  async disconnect(owner: CalendarOwner) {
    await this.prisma.providerCalendarConnection.deleteMany({
      where: { ...connectionOwnerFilter(owner), calendarType: 'microsoft' },
    });
    return { disconnected: true };
  }

  private async exchangeCode(code: string): Promise<TokenResponse> {
    const { clientId, clientSecret, redirectUri } = this.requireConfig();
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
      scope: SCOPES,
    });
    return this.postToken(body);
  }

  private async refreshAccessToken(refreshToken: string): Promise<TokenResponse> {
    const { clientId, clientSecret } = this.requireConfig();
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
      scope: SCOPES,
    });
    return this.postToken(body);
  }

  private async postToken(body: URLSearchParams): Promise<TokenResponse> {
    const res = await fetch(`${AUTH_BASE}/${this.tenant()}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const json = (await res.json()) as TokenResponse;
    if (!res.ok || json.error) {
      this.logger.warn(`Microsoft token error: ${json.error_description ?? json.error ?? res.status}`);
      throw new BadRequestException('Microsoft OAuth token exchange failed');
    }
    return json;
  }

  private async getAccessToken(owner: CalendarOwner): Promise<string | null> {
    const conn = await this.prisma.providerCalendarConnection.findUnique({
      where: connectionWhere(owner, 'microsoft'),
    });
    if (!conn) return null;

    const skewMs = 60_000;
    if (conn.expiresAt.getTime() - skewMs > Date.now()) {
      return conn.accessToken;
    }

    try {
      const tokens = await this.refreshAccessToken(conn.refreshToken);
      if (!tokens.access_token) return null;
      const expiresAt = new Date(Date.now() + (tokens.expires_in ?? 3600) * 1000);
      await this.prisma.providerCalendarConnection.update({
        where: { id: conn.id },
        data: {
          accessToken: tokens.access_token,
          ...(tokens.refresh_token ? { refreshToken: tokens.refresh_token } : {}),
          expiresAt,
        },
      });
      return tokens.access_token;
    } catch (e) {
      this.logger.warn(
        `Failed to refresh Microsoft tokens for ${owner.kind} ${owner.id}`,
        e,
      );
      return null;
    }
  }

  private eventPayload(appt: {
    startUtc: Date;
    endUtc: Date;
    notes: string | null;
    manageToken: string;
    service: { name: string };
    customer: { name: string; email: string };
    location: { timezone: string };
  }) {
    const webUrl = process.env.WEB_URL ?? 'http://localhost:3002';
    return {
      subject: `${appt.service.name} — ${appt.customer.name}`,
      body: {
        contentType: 'Text',
        content: [
          `Customer: ${appt.customer.name}`,
          `Email: ${appt.customer.email}`,
          appt.notes ? `Notes: ${appt.notes}` : null,
          `Manage: ${webUrl}/manage/${appt.manageToken}`,
        ]
          .filter(Boolean)
          .join('\n'),
      },
      start: {
        dateTime: appt.startUtc.toISOString().replace(/\.\d{3}Z$/, ''),
        timeZone: 'UTC',
      },
      end: {
        dateTime: appt.endUtc.toISOString().replace(/\.\d{3}Z$/, ''),
        timeZone: 'UTC',
      },
    };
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

    const accessToken = await this.getAccessToken({ kind: 'provider', id: appt.providerId });
    if (!accessToken) return;

    const payload = this.eventPayload(appt);

    try {
      if (appt.microsoftCalendarEventId) {
        const res = await fetch(`${GRAPH_BASE}/me/events/${appt.microsoftCalendarEventId}`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });
        if (res.ok) return;
        // Event missing on Outlook — create a fresh one below
        if (res.status !== 404) {
          this.logger.warn(
            `Microsoft Calendar update failed for ${appointmentId}: ${res.status} ${await res.text()}`,
          );
          return;
        }
      }

      const created = await fetch(`${GRAPH_BASE}/me/events`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (!created.ok) {
        this.logger.warn(
          `Microsoft Calendar create failed for ${appointmentId}: ${created.status} ${await created.text()}`,
        );
        return;
      }
      const data = (await created.json()) as { id?: string };
      if (data.id) {
        await this.prisma.appointment.update({
          where: { id: appt.id },
          data: { microsoftCalendarEventId: data.id },
        });
      }
    } catch (e) {
      this.logger.warn(`Microsoft Calendar upsert failed for appointment ${appointmentId}`, e);
    }
  }

  async deleteAppointmentEvent(appointmentId: string): Promise<void> {
    if (!this.isConfigured()) return;

    const appt = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
    });
    if (!appt?.microsoftCalendarEventId) return;

    const accessToken = await this.getAccessToken({ kind: 'provider', id: appt.providerId });
    if (!accessToken) return;

    try {
      const res = await fetch(`${GRAPH_BASE}/me/events/${appt.microsoftCalendarEventId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok && res.status !== 404) {
        this.logger.warn(
          `Microsoft Calendar delete failed for ${appointmentId}: ${res.status} ${await res.text()}`,
        );
      }
    } catch (e) {
      this.logger.warn(`Microsoft Calendar delete failed for appointment ${appointmentId}`, e);
    }

    await this.prisma.appointment.update({
      where: { id: appt.id },
      data: { microsoftCalendarEventId: null },
    });
  }

  async listEvents(
    owner: CalendarOwner,
    fromIso: string,
    toIso: string,
  ): Promise<Array<{ id: string; startUtc: string; endUtc: string; title: string }>> {
    if (!this.isConfigured()) return [];
    const accessToken = await this.getAccessToken(owner);
    if (!accessToken) return [];

    const startParam = fromIso.replace(/\.\d{3}Z$/, '');
    const endParam = toIso.replace(/\.\d{3}Z$/, '');

    try {
      const calendarIds = new Set<string>(['']);
      try {
        const calRes = await fetch(`${GRAPH_BASE}/me/calendars?$select=id,name,canEdit`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (calRes.ok) {
          const calJson = (await calRes.json()) as { value?: Array<{ id?: string }> };
          for (const c of calJson.value ?? []) {
            if (c.id) calendarIds.add(c.id);
          }
        } else {
          this.logger.warn(`Microsoft calendars list failed: ${calRes.status} ${await calRes.text()}`);
        }
      } catch (e) {
        this.logger.warn(`Microsoft calendars list failed for ${owner.kind} ${owner.id}`, e);
      }

      const out: Array<{ id: string; startUtc: string; endUtc: string; title: string }> = [];
      const seen = new Set<string>();

      for (const calendarId of calendarIds) {
        let nextUrl: string | null = (() => {
          const url = calendarId
            ? new URL(`${GRAPH_BASE}/me/calendars/${encodeURIComponent(calendarId)}/calendarView`)
            : new URL(`${GRAPH_BASE}/me/calendarView`);
          url.searchParams.set('startDateTime', startParam);
          url.searchParams.set('endDateTime', endParam);
          url.searchParams.set('$top', '100');
          url.searchParams.set('$orderby', 'start/dateTime');
          url.searchParams.set('$select', 'id,subject,start,end,isCancelled');
          return url.toString();
        })();

        let pages = 0;
        while (nextUrl && pages < 20) {
          pages += 1;
          try {
            const res = await fetch(nextUrl, {
              headers: {
                Authorization: `Bearer ${accessToken}`,
                Prefer: 'outlook.timezone="UTC"',
              },
            });
            if (!res.ok) {
              this.logger.warn(
                `Microsoft calendarView failed (${calendarId || 'default'}): ${res.status} ${await res.text()}`,
              );
              break;
            }

            const json = (await res.json()) as {
              value?: Array<{
                id?: string;
                subject?: string;
                isCancelled?: boolean;
                start?: { dateTime?: string; timeZone?: string };
                end?: { dateTime?: string; timeZone?: string };
              }>;
              '@odata.nextLink'?: string;
            };

            for (const ev of json.value ?? []) {
              if (!ev.id || ev.isCancelled) continue;
              if (seen.has(ev.id)) continue;
              const startRaw = ev.start?.dateTime;
              const endRaw = ev.end?.dateTime;
              if (!startRaw || !endRaw) continue;
              const startUtc = new Date(startRaw.endsWith('Z') ? startRaw : `${startRaw}Z`).toISOString();
              const endUtc = new Date(endRaw.endsWith('Z') ? endRaw : `${endRaw}Z`).toISOString();
              seen.add(ev.id);
              out.push({
                id: ev.id,
                startUtc,
                endUtc,
                title: (ev.subject ?? '').trim() || 'Outlook event',
              });
            }
            nextUrl = json['@odata.nextLink'] ?? null;
          } catch (e) {
            this.logger.warn(`Microsoft calendarView failed for ${calendarId || 'default'}`, e);
            break;
          }
        }
      }

      return out;
    } catch (e) {
      this.logger.warn(`Microsoft Calendar list failed for ${owner.kind} ${owner.id}`, e);
      return [];
    }
  }
}
