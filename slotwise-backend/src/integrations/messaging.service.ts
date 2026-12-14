import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { UnipileWhatsAppService } from './unipile-whatsapp.service';
import { isValidPhoneInput } from './phone.util';

export const MESSAGING_CHANNEL = {
  RESEND: 'resend',
  WHATSAPP: 'whatsapp',
} as const;

export const MESSAGING_STATUS = {
  CONNECTED: 'connected',
  DISCONNECTED: 'disconnected',
  PAUSED: 'paused',
  ERRORED: 'errored',
} as const;

type WhatsAppProviderStatus =
  | typeof MESSAGING_STATUS.CONNECTED
  | typeof MESSAGING_STATUS.DISCONNECTED
  | typeof MESSAGING_STATUS.PAUSED
  | typeof MESSAGING_STATUS.ERRORED;

type UnipileAccountLive = {
  exists: boolean;
  healthy: boolean;
  status: WhatsAppProviderStatus;
  displayPhone: string | null;
};

/**
 * Signature bound to one organization, added to the hosted-auth notify_url.
 * Unipile calls that URL back verbatim, so a forged "account connected"
 * callback cannot name an organization it did not get a link for.
 */
function unipileNotifySignature(organizationId: string): string {
  const secret = (process.env.UNIPILE_WEBHOOK_SECRET ?? process.env.JWT_SECRET ?? '').trim();
  if (!secret) throw new Error('JWT_SECRET is required');
  return createHmac('sha256', secret).update(`unipile-notify:${organizationId}`).digest('hex');
}

function isValidUnipileNotifySignature(organizationId: string, signature: string | undefined) {
  if (!signature) return false;
  const expected = Buffer.from(unipileNotifySignature(organizationId));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

function maskSecret(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  const trimmed = value.trim();
  if (trimmed.length <= 4) return '****';
  return `****${trimmed.slice(-4)}`;
}

function truncateId(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  const trimmed = value.trim();
  if (trimmed.length <= 8) return trimmed;
  return `${trimmed.slice(0, 4)}…${trimmed.slice(-4)}`;
}

function mapUnipileLifecycleMessage(message: string | null | undefined): WhatsAppProviderStatus | null {
  const normalized = (message ?? '').trim().toUpperCase();
  if (!normalized) return null;
  if (normalized === 'OK' || normalized === 'CREATION_SUCCESS' || normalized === 'RECONNECTED' || normalized === 'SYNC_SUCCESS') {
    return MESSAGING_STATUS.CONNECTED;
  }
  if (normalized === 'CONNECTING') return MESSAGING_STATUS.CONNECTED;
  if (normalized === 'DELETED') return MESSAGING_STATUS.DISCONNECTED;
  if (normalized === 'CREDENTIALS' || normalized === 'PERMISSIONS' || normalized === 'STOPPED') {
    return MESSAGING_STATUS.DISCONNECTED;
  }
  if (normalized === 'ERROR') return MESSAGING_STATUS.ERRORED;
  if (normalized === 'PAUSED') return MESSAGING_STATUS.PAUSED;
  if (normalized === 'DISCONNECTED') return MESSAGING_STATUS.DISCONNECTED;
  if (normalized === 'RUNNING') return MESSAGING_STATUS.CONNECTED;
  if (normalized === 'ERRORED') return MESSAGING_STATUS.ERRORED;
  return null;
}

function interpretUnipileAccount(data: Record<string, unknown>): UnipileAccountLive {
  const displayPhone =
    ((data?.connection_params as { im?: { phone_number?: string } } | undefined)?.im
      ?.phone_number ?? null) ||
    null;

  const topStatus = String(data?.status ?? '').toLowerCase();
  if (topStatus === 'running') {
    return { exists: true, healthy: true, status: MESSAGING_STATUS.CONNECTED, displayPhone };
  }
  if (topStatus === 'paused') {
    return { exists: true, healthy: false, status: MESSAGING_STATUS.PAUSED, displayPhone };
  }
  if (topStatus === 'errored') {
    return { exists: true, healthy: false, status: MESSAGING_STATUS.ERRORED, displayPhone };
  }
  if (topStatus === 'disconnected') {
    return { exists: true, healthy: false, status: MESSAGING_STATUS.DISCONNECTED, displayPhone };
  }

  const sources = Array.isArray(data?.sources) ? data.sources : [];
  const sourceStatuses = sources
    .map((s) => String((s as { status?: string })?.status ?? '').toUpperCase())
    .filter(Boolean);

  if (sourceStatuses.some((s) => s === 'CREDENTIALS' || s === 'PERMISSIONS' || s === 'STOPPED')) {
    return { exists: true, healthy: false, status: MESSAGING_STATUS.DISCONNECTED, displayPhone };
  }
  if (sourceStatuses.some((s) => s === 'ERROR')) {
    return { exists: true, healthy: false, status: MESSAGING_STATUS.ERRORED, displayPhone };
  }
  if (sourceStatuses.length === 0 || sourceStatuses.every((s) => s === 'OK' || s === 'CONNECTING')) {
    return { exists: true, healthy: true, status: MESSAGING_STATUS.CONNECTED, displayPhone };
  }

  return { exists: true, healthy: false, status: MESSAGING_STATUS.DISCONNECTED, displayPhone };
}

@Injectable()
export class MessagingService {
  private readonly logger = new Logger(MessagingService.name);

  constructor(
    private prisma: PrismaService,
    private whatsapp: UnipileWhatsAppService,
  ) {}

  async getStatus(organizationId: string) {
    const [resend, whatsappRaw] = await Promise.all([
      this.prisma.organizationMessagingConnection.findUnique({
        where: {
          organizationId_channel: {
            organizationId,
            channel: MESSAGING_CHANNEL.RESEND,
          },
        },
      }),
      this.prisma.organizationMessagingConnection.findUnique({
        where: {
          organizationId_channel: {
            organizationId,
            channel: MESSAGING_CHANNEL.WHATSAPP,
          },
        },
      }),
    ]);

    const whatsapp = await this.syncWhatsAppWithUnipile(organizationId, whatsappRaw);

    const resendConnected =
      resend?.status === MESSAGING_STATUS.CONNECTED &&
      Boolean(resend.resendApiKey?.trim() && resend.resendFromEmail?.trim());

    const providerStatus = (whatsapp?.status ?? MESSAGING_STATUS.DISCONNECTED) as WhatsAppProviderStatus;
    const whatsappConnected =
      providerStatus === MESSAGING_STATUS.CONNECTED &&
      Boolean(whatsapp?.unipileAccountId?.trim());

    return {
      resend: {
        connected: resendConnected,
        fromEmail: resendConnected ? resend?.resendFromEmail ?? null : null,
        fromName: resendConnected ? resend?.resendFromName ?? null : null,
        apiKeyLast4: resendConnected ? maskSecret(resend?.resendApiKey) : null,
        connectedAt: resendConnected ? resend?.connectedAt?.toISOString() ?? null : null,
        fallback: 'Platform SMTP is used when Resend is not connected.',
      },
      whatsapp: {
        connected: whatsappConnected,
        status: whatsappConnected ? MESSAGING_STATUS.CONNECTED : providerStatus,
        accountId: whatsapp?.unipileAccountId ? truncateId(whatsapp.unipileAccountId) : null,
        displayPhone: whatsappConnected ? whatsapp?.displayPhone ?? null : null,
        connectedAt: whatsappConnected ? whatsapp?.connectedAt?.toISOString() ?? null : null,
        canReconnect: Boolean(whatsapp?.unipileAccountId?.trim()) && !whatsappConnected,
        platformReady: Boolean(
          process.env.UNIPILE_API_KEY && process.env.UNIPILE_API_URL,
        ),
      },
    };
  }

  private async syncWhatsAppWithUnipile(
    organizationId: string,
    whatsapp: {
      id: string;
      status: string;
      unipileAccountId: string | null;
      displayPhone: string | null;
      connectedAt: Date | null;
    } | null,
  ) {
    const accountId = whatsapp?.unipileAccountId?.trim();
    if (!whatsapp || !accountId) return whatsapp;
    if (!process.env.UNIPILE_API_KEY || !process.env.UNIPILE_API_URL) return whatsapp;

    const live = await this.fetchUnipileAccount(accountId);
    if (!live) return whatsapp;
    if (!live.exists) {
      await this.prisma.organizationMessagingConnection.deleteMany({
        where: {
          organizationId,
          channel: MESSAGING_CHANNEL.WHATSAPP,
        },
      });
      this.logger.warn(
        `WhatsApp account ${accountId} missing on Unipile; cleared connection for org ${organizationId}`,
      );
      return null;
    }

    const nextStatus = live.status;
    const nextPhone = live.displayPhone ?? whatsapp.displayPhone;
    if (whatsapp.status === nextStatus && whatsapp.displayPhone === nextPhone) {
      return whatsapp;
    }

    const updated = await this.prisma.organizationMessagingConnection.update({
      where: { id: whatsapp.id },
      data: {
        status: nextStatus,
        displayPhone: nextPhone,
        ...(nextStatus === MESSAGING_STATUS.CONNECTED && !whatsapp.connectedAt
          ? { connectedAt: new Date() }
          : {}),
      },
    });

    if (nextStatus !== MESSAGING_STATUS.CONNECTED) {
      this.logger.warn(
        `WhatsApp org ${organizationId} marked ${nextStatus} (Unipile account ${accountId})`,
      );
    }

    return updated;
  }

  private async fetchUnipileAccount(accountId: string): Promise<UnipileAccountLive | null> {
    const apiKey = process.env.UNIPILE_API_KEY?.trim();
    const baseUrl = process.env.UNIPILE_API_URL?.replace(/\/$/, '');
    if (!apiKey || !baseUrl) return null;

    try {
      const res = await fetch(`${baseUrl}/api/v1/accounts/${encodeURIComponent(accountId)}`, {
        method: 'GET',
        headers: {
          'X-API-KEY': apiKey,
          accept: 'application/json',
        },
      });

      if (res.status === 404) {
        return {
          exists: false,
          healthy: false,
          status: MESSAGING_STATUS.DISCONNECTED,
          displayPhone: null,
        };
      }

      if (!res.ok) {
        const errBody = await res.text();
        this.logger.warn(`Unipile get account failed (${res.status}): ${errBody}`);
        return null;
      }

      const data = (await res.json()) as Record<string, unknown>;
      return interpretUnipileAccount(data);
    } catch (e) {
      this.logger.warn(`Unipile get account request failed for ${accountId}`, e);
      return null;
    }
  }

  async verifyResendApiKey(apiKeyRaw: string) {
    const apiKey = apiKeyRaw?.trim();
    if (!apiKey) throw new BadRequestException('Resend API key is required');

    const domains = await this.fetchResendDomains(apiKey);
    return {
      valid: true,
      domains,
      verifiedDomains: domains.filter((d) => d.verified),
    };
  }

  async connectResend(
    organizationId: string,
    body: { apiKey: string; fromEmail: string; fromName?: string | null },
  ) {
    const apiKey = body.apiKey?.trim();
    const fromEmail = body.fromEmail?.trim().toLowerCase();
    const fromName = body.fromName?.trim() || null;

    if (!apiKey) throw new BadRequestException('Resend API key is required');
    if (!fromEmail || !fromEmail.includes('@')) {
      throw new BadRequestException('A valid from email is required');
    }

    const domains = await this.fetchResendDomains(apiKey);
    const emailDomain = fromEmail.split('@')[1]?.toLowerCase();
    const matched = domains.find(
      (d) => d.name.toLowerCase() === emailDomain && d.verified,
    );
    if (!matched) {
      throw new BadRequestException(
        `From email must use a verified Resend domain. "${emailDomain ?? 'unknown'}" is not verified.`,
      );
    }

    const now = new Date();
    await this.prisma.organizationMessagingConnection.upsert({
      where: {
        organizationId_channel: {
          organizationId,
          channel: MESSAGING_CHANNEL.RESEND,
        },
      },
      create: {
        organizationId,
        channel: MESSAGING_CHANNEL.RESEND,
        status: MESSAGING_STATUS.CONNECTED,
        resendApiKey: apiKey,
        resendFromEmail: fromEmail,
        resendFromName: fromName,
        connectedAt: now,
      },
      update: {
        status: MESSAGING_STATUS.CONNECTED,
        resendApiKey: apiKey,
        resendFromEmail: fromEmail,
        resendFromName: fromName,
        connectedAt: now,
      },
    });

    return this.getStatus(organizationId);
  }

  private async fetchResendDomains(apiKey: string): Promise<
    Array<{
      id: string;
      name: string;
      status: string;
      verified: boolean;
      region: string | null;
    }>
  > {
    let res: Response;
    try {
      res = await fetch('https://api.resend.com/domains', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          accept: 'application/json',
        },
      });
    } catch (e) {
      this.logger.error('Resend domains request failed', e);
      throw new ServiceUnavailableException('Could not reach Resend. Try again.');
    }

    if (res.status === 401 || res.status === 403) {
      throw new BadRequestException('Invalid Resend API key');
    }
    if (!res.ok) {
      const errBody = await res.text();
      this.logger.error(`Resend domains failed (${res.status}): ${errBody}`);
      throw new BadRequestException('Could not verify Resend API key');
    }

    const payload = (await res.json()) as {
      data?: Array<{
        id?: string;
        name?: string;
        status?: string;
        region?: string;
      }>;
    };

    return (payload.data ?? [])
      .filter((d) => Boolean(d.id && d.name))
      .map((d) => {
        const status = (d.status ?? 'unknown').toLowerCase();
        return {
          id: d.id as string,
          name: d.name as string,
          status,
          verified: status === 'verified' || status === 'partially_verified',
          region: d.region ?? null,
        };
      });
  }

  async disconnectResend(organizationId: string) {
    await this.prisma.organizationMessagingConnection.deleteMany({
      where: {
        organizationId,
        channel: MESSAGING_CHANNEL.RESEND,
      },
    });
    return this.getStatus(organizationId);
  }

  async sendTestResendEmail(
    organizationId: string,
    body: { to: string; subject?: string; message?: string },
  ) {
    const to = body.to?.trim().toLowerCase();
    if (!to || !to.includes('@')) {
      throw new BadRequestException('A valid recipient email is required');
    }

    const connection = await this.prisma.organizationMessagingConnection.findUnique({
      where: {
        organizationId_channel: {
          organizationId,
          channel: MESSAGING_CHANNEL.RESEND,
        },
      },
    });

    if (
      connection?.status !== MESSAGING_STATUS.CONNECTED ||
      !connection.resendApiKey?.trim() ||
      !connection.resendFromEmail?.trim()
    ) {
      throw new BadRequestException('Connect Resend before sending a test email');
    }

    const subject = body.subject?.trim() || 'Slotwise test email';
    const message =
      body.message?.trim() ||
      'This is a test email from your Slotwise Resend integration. If you received this, email sending is working.';
    const fromName = connection.resendFromName?.trim() || 'Slotwise';
    const from = `"${fromName}" <${connection.resendFromEmail.trim()}>`;
    const html = `<p>${message
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br />')}</p>`;

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${connection.resendApiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, html }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      this.logger.error(`Resend test email failed (${res.status}): ${errBody}`);
      throw new BadRequestException('Could not send test email via Resend');
    }

    return { ok: true, to, subject };
  }

  async sendTestWhatsApp(
    organizationId: string,
    body: { to: string; message?: string },
  ) {
    const to = body.to?.trim();
    if (!to || !isValidPhoneInput(to)) {
      throw new BadRequestException('A valid recipient phone number is required');
    }

    const message =
      body.message?.trim() ||
      'This is a test message from your Slotwise WhatsApp integration. If you received this, messaging is working.';

    const result = await this.whatsapp.send(to, message, organizationId);
    if (result === 'skipped') {
      throw new BadRequestException(
        'WhatsApp is not connected or is unavailable. Reconnect and try again.',
      );
    }

    return { ok: true, to };
  }

  async createWhatsAppConnectLink(organizationId: string): Promise<{ url: string }> {
    const apiKey = process.env.UNIPILE_API_KEY?.trim();
    const apiUrl = process.env.UNIPILE_API_URL?.replace(/\/$/, '');
    if (!apiKey || !apiUrl) {
      throw new ServiceUnavailableException(
        'WhatsApp linking is not configured on this platform (missing Unipile credentials).',
      );
    }

    const webUrl = (process.env.WEB_URL ?? 'http://localhost:3002').replace(/\/$/, '');
    const notifyBase = (
      process.env.UNIPILE_WEBHOOK_URL?.trim() ||
      `${(
        process.env.API_PUBLIC_URL ??
        process.env.API_URL ??
        'http://localhost:3003'
      ).replace(/\/$/, '')}/integrations/unipile/notify`
    ).replace(/\/$/, '');
    const notifyUrlWithSig = new URL(notifyBase);
    notifyUrlWithSig.searchParams.set('org_sig', unipileNotifySignature(organizationId));
    const notifyUrl = notifyUrlWithSig.toString();

    const existing = await this.prisma.organizationMessagingConnection.findUnique({
      where: {
        organizationId_channel: {
          organizationId,
          channel: MESSAGING_CHANNEL.WHATSAPP,
        },
      },
    });
    const existingAccountId = existing?.unipileAccountId?.trim();

    const expiresOn = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const payload: Record<string, unknown> = {
      type: existingAccountId ? 'reconnect' : 'create',
      providers: ['WHATSAPP'],
      api_url: apiUrl,
      expiresOn,
      name: organizationId,
      notify_url: notifyUrl,
      success_redirect_url: `${webUrl}/admin/integrations?whatsapp=connected`,
      failure_redirect_url: `${webUrl}/admin/integrations?whatsapp=error`,
    };
    if (existingAccountId) {
      payload.account_id = existingAccountId;
    }

    const res = await fetch(`${apiUrl}/api/v1/hosted/accounts/link`, {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey,
        accept: 'application/json',
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errBody = await res.text();
      this.logger.error(`Unipile hosted auth link failed (${res.status}): ${errBody}`);
      throw new ServiceUnavailableException('Could not start WhatsApp connection. Try again.');
    }

    const data = (await res.json()) as { url?: string };
    if (!data.url) {
      throw new ServiceUnavailableException('Unipile did not return a connect URL.');
    }

    return { url: data.url };
  }

  async disconnectWhatsApp(organizationId: string) {
    const existing = await this.prisma.organizationMessagingConnection.findUnique({
      where: {
        organizationId_channel: {
          organizationId,
          channel: MESSAGING_CHANNEL.WHATSAPP,
        },
      },
    });

    const accountId = existing?.unipileAccountId?.trim();
    if (accountId && process.env.UNIPILE_API_KEY && process.env.UNIPILE_API_URL) {
      try {
        const baseUrl = process.env.UNIPILE_API_URL.replace(/\/$/, '');
        await fetch(`${baseUrl}/api/v1/accounts/${encodeURIComponent(accountId)}`, {
          method: 'DELETE',
          headers: {
            'X-API-KEY': process.env.UNIPILE_API_KEY,
            accept: 'application/json',
          },
        });
      } catch (e) {
        this.logger.warn(`Failed to delete Unipile account ${accountId}`, e);
      }
    }

    await this.prisma.organizationMessagingConnection.deleteMany({
      where: {
        organizationId,
        channel: MESSAGING_CHANNEL.WHATSAPP,
      },
    });

    return this.getStatus(organizationId);
  }

  /**
   * Public callback from Unipile. Nothing in the body is trusted on its own:
   * hosted-auth callbacks must carry the per-organization signature we put in
   * the notify_url, and every account must exist in our Unipile workspace.
   * Status-only events trigger a live re-check instead of being applied as sent.
   */
  async handleUnipileNotify(
    body: Record<string, unknown>,
    orgSignature?: string,
  ): Promise<{ ok: boolean }> {
    // Hosted auth notify_url: { status, account_id, name }
    const hostedStatus = typeof body.status === 'string' ? body.status.trim() : '';
    const hostedAccountId =
      typeof body.account_id === 'string' ? body.account_id.trim() : '';
    const organizationId = typeof body.name === 'string' ? body.name.trim() : '';

    if (hostedAccountId && organizationId && hostedStatus) {
      if (!isValidUnipileNotifySignature(organizationId, orgSignature)) {
        this.logger.warn(`Rejected unsigned Unipile notify for org ${organizationId}`);
        return { ok: false };
      }
      const live = await this.fetchUnipileAccount(hostedAccountId);
      if (live && !live.exists) {
        this.logger.warn(`Unipile notify for account ${hostedAccountId} not in our workspace`);
        return { ok: false };
      }
      if (hostedStatus === 'CREATION_SUCCESS' || hostedStatus === 'RECONNECTED') {
        return this.markWhatsAppConnected(organizationId, hostedAccountId);
      }
      const mapped = mapUnipileLifecycleMessage(hostedStatus);
      if (mapped && mapped !== MESSAGING_STATUS.CONNECTED) {
        await this.applyWhatsAppStatusByOrg(organizationId, hostedAccountId, mapped);
        return { ok: true };
      }
      this.logger.log(`Ignoring Unipile notify status=${hostedStatus} for org ${organizationId}`);
      return { ok: true };
    }

    // Account status webhook: { AccountStatus: { account_id, message, account_type } }
    const accountStatus = (body.AccountStatus ?? body.account_status) as
      | { account_id?: string; message?: string }
      | undefined;
    if (accountStatus?.account_id) {
      const mapped = mapUnipileLifecycleMessage(accountStatus.message);
      if (!mapped) {
        this.logger.log(
          `Ignoring Unipile AccountStatus message=${accountStatus.message} for ${accountStatus.account_id}`,
        );
        return { ok: true };
      }
      await this.refreshWhatsAppStatusByAccountId(accountStatus.account_id.trim());
      return { ok: true };
    }

    // Event-style payloads: account.status.disconnected / paused / running / errored
    const eventName = String(body.event ?? body.type ?? '').toLowerCase();
    const eventAccountId =
      typeof body.account_id === 'string'
        ? body.account_id.trim()
        : typeof (body.data as { account_id?: string } | undefined)?.account_id === 'string'
          ? (body.data as { account_id: string }).account_id.trim()
          : '';
    if (eventAccountId && eventName.includes('account.status')) {
      let mapped: WhatsAppProviderStatus | null = null;
      if (eventName.includes('running')) mapped = MESSAGING_STATUS.CONNECTED;
      else if (eventName.includes('paused')) mapped = MESSAGING_STATUS.PAUSED;
      else if (eventName.includes('errored') || eventName.includes('error')) {
        mapped = MESSAGING_STATUS.ERRORED;
      } else if (eventName.includes('disconnected')) {
        mapped = MESSAGING_STATUS.DISCONNECTED;
      }
      if (mapped) {
        await this.refreshWhatsAppStatusByAccountId(eventAccountId);
      }
      return { ok: true };
    }

    this.logger.warn('Unipile notify payload not recognized');
    return { ok: false };
  }

  private async markWhatsAppConnected(organizationId: string, accountId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true },
    });
    if (!org) {
      this.logger.warn(`Unipile notify for unknown organization ${organizationId}`);
      return { ok: false };
    }

    const now = new Date();
    await this.prisma.organizationMessagingConnection.upsert({
      where: {
        organizationId_channel: {
          organizationId,
          channel: MESSAGING_CHANNEL.WHATSAPP,
        },
      },
      create: {
        organizationId,
        channel: MESSAGING_CHANNEL.WHATSAPP,
        status: MESSAGING_STATUS.CONNECTED,
        unipileAccountId: accountId,
        connectedAt: now,
      },
      update: {
        status: MESSAGING_STATUS.CONNECTED,
        unipileAccountId: accountId,
        connectedAt: now,
      },
    });

    this.logger.log(`WhatsApp connected for org ${organizationId} (account ${accountId})`);
    return { ok: true };
  }

  private async applyWhatsAppStatusByOrg(
    organizationId: string,
    accountId: string,
    status: WhatsAppProviderStatus,
  ) {
    if (status === MESSAGING_STATUS.CONNECTED) {
      await this.markWhatsAppConnected(organizationId, accountId);
      return;
    }

    await this.prisma.organizationMessagingConnection.upsert({
      where: {
        organizationId_channel: {
          organizationId,
          channel: MESSAGING_CHANNEL.WHATSAPP,
        },
      },
      create: {
        organizationId,
        channel: MESSAGING_CHANNEL.WHATSAPP,
        status,
        unipileAccountId: accountId,
      },
      update: {
        status,
        unipileAccountId: accountId,
      },
    });
    this.logger.warn(
      `WhatsApp org ${organizationId} set to ${status} via notify (account ${accountId})`,
    );
  }

  /** Apply the account's real status from Unipile's API, not the payload's. */
  private async refreshWhatsAppStatusByAccountId(accountId: string) {
    const live = await this.fetchUnipileAccount(accountId);
    if (!live) {
      this.logger.warn(`Could not confirm Unipile status for account ${accountId}; ignoring event`);
      return;
    }
    await this.applyWhatsAppStatusByAccountId(
      accountId,
      live.exists ? live.status : MESSAGING_STATUS.DISCONNECTED,
    );
  }

  private async applyWhatsAppStatusByAccountId(
    accountId: string,
    status: WhatsAppProviderStatus,
  ) {
    const existing = await this.prisma.organizationMessagingConnection.findFirst({
      where: {
        channel: MESSAGING_CHANNEL.WHATSAPP,
        unipileAccountId: accountId,
      },
    });
    if (!existing) {
      this.logger.warn(`Unipile status update for unknown account ${accountId}`);
      return;
    }

    if (status === MESSAGING_STATUS.DISCONNECTED && !accountId) {
      await this.prisma.organizationMessagingConnection.delete({ where: { id: existing.id } });
      return;
    }

    await this.prisma.organizationMessagingConnection.update({
      where: { id: existing.id },
      data: { status },
    });
    this.logger.warn(
      `WhatsApp org ${existing.organizationId} set to ${status} (account ${accountId})`,
    );
  }
}
