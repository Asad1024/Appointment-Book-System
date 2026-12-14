import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { isValidPhoneInput, toWhatsAppAttendeeId } from './phone.util';

const WHATSAPP_CHANNEL = 'whatsapp';
const CONNECTED = 'connected';

export type WhatsAppSendResult = 'sent' | 'skipped';

@Injectable()
export class UnipileWhatsAppService {
  private readonly logger = new Logger(UnipileWhatsAppService.name);

  constructor(private prisma: PrismaService) {}

  isPlatformConfigured(): boolean {
    return Boolean(process.env.UNIPILE_API_KEY && process.env.UNIPILE_API_URL);
  }

  /** @deprecated Use isPlatformConfigured(); WhatsApp requires a per-org connection. */
  isConfigured(): boolean {
    return this.isPlatformConfigured();
  }

  async getConnectedAccountId(organizationId: string): Promise<string | null> {
    const connection = await this.prisma.organizationMessagingConnection.findUnique({
      where: {
        organizationId_channel: {
          organizationId,
          channel: WHATSAPP_CHANNEL,
        },
      },
    });
    if (
      connection?.status !== CONNECTED ||
      !connection.unipileAccountId?.trim()
    ) {
      return null;
    }
    return connection.unipileAccountId.trim();
  }

  async send(
    toPhone: string,
    text: string,
    organizationId: string,
  ): Promise<WhatsAppSendResult> {
    const trimmed = toPhone.trim();
    if (!isValidPhoneInput(trimmed)) {
      throw new Error('Invalid phone number');
    }

    const accountId = await this.getConnectedAccountId(organizationId);
    if (!accountId) {
      this.logger.log(
        `WhatsApp not connected for org ${organizationId}; skipped send to ${trimmed}`,
      );
      return 'skipped';
    }

    if (!this.isPlatformConfigured()) {
      this.logger.log(`[DEV WhatsApp] To: ${trimmed}\n${text}`);
      return 'sent';
    }

    const apiKey = process.env.UNIPILE_API_KEY!;
    const baseUrl = process.env.UNIPILE_API_URL!.replace(/\/$/, '');
    const attendeeId = toWhatsAppAttendeeId(trimmed);

    const form = new FormData();
    form.append('account_id', accountId);
    form.append('text', text);
    form.append('attendees_ids', attendeeId);

    const res = await fetch(`${baseUrl}/api/v1/chats`, {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey,
        accept: 'application/json',
      },
      body: form,
    });

    if (!res.ok) {
      const errBody = await res.text();
      const lower = errBody.toLowerCase();
      if (
        res.status === 401 ||
        res.status === 403 ||
        lower.includes('inactive_subscription') ||
        lower.includes('invalid_authorization') ||
        lower.includes('credentials')
      ) {
        const nextStatus =
          lower.includes('inactive_subscription') || lower.includes('paused')
            ? 'paused'
            : 'disconnected';
        await this.prisma.organizationMessagingConnection.updateMany({
          where: {
            organizationId,
            channel: WHATSAPP_CHANNEL,
            unipileAccountId: accountId,
          },
          data: { status: nextStatus },
        });
        this.logger.warn(
          `WhatsApp org ${organizationId} marked ${nextStatus} after Unipile send failure`,
        );
        return 'skipped';
      }
      throw new Error(`Unipile WhatsApp failed (${res.status}): ${errBody}`);
    }

    return 'sent';
  }
}
