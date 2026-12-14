import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { PrismaService } from '../prisma/prisma.service';

const RESEND_CHANNEL = 'resend';
const CONNECTED = 'connected';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor(private prisma: PrismaService) {
    this.transporter = this.createTransporter();
  }

  private normalizeSecret(raw: string | undefined): string | undefined {
    if (!raw) return raw;
    const trimmed = raw.trim();
    if (
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'"))
    ) {
      return trimmed.slice(1, -1);
    }
    return trimmed;
  }

  private createTransporter(): nodemailer.Transporter | null {
    if (!process.env.SMTP_HOST) return null;
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: false,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: this.normalizeSecret(process.env.SMTP_PASS) }
        : undefined,
    });
  }

  private platformSmtpFromAddress(): string {
    const email =
      process.env.SMTP_FROM_EMAIL ??
      process.env.EMAIL_FROM ??
      'noreply@appointments.local';
    const name = process.env.SMTP_FROM_NAME?.trim() || 'Slotwise';
    return `"${name}" <${email}>`;
  }

  private platformResendConfig(): { apiKey: string; from: string } | null {
    const apiKey = this.normalizeSecret(process.env.RESEND_API_KEY)?.trim();
    const email =
      process.env.RESEND_FROM_EMAIL?.trim() ||
      process.env.SMTP_FROM_EMAIL?.trim() ||
      process.env.EMAIL_FROM?.trim();
    if (!apiKey || !email) return null;
    const name = process.env.RESEND_FROM_NAME?.trim() || 'Slotwise';
    return { apiKey, from: `"${name}" <${email}>` };
  }

  private async sendViaResend(
    apiKey: string,
    from: string,
    to: string,
    subject: string,
    html: string,
  ): Promise<void> {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, html }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Resend failed (${res.status}): ${errBody}`);
    }
  }

  private async sendViaSmtp(to: string, subject: string, html: string): Promise<void> {
    const from = this.platformSmtpFromAddress();

    if (!this.transporter) {
      throw new Error('SMTP is not configured');
    }

    try {
      await this.transporter.sendMail({ from, to, subject, html });
      return;
    } catch (firstError) {
      this.logger.warn(`SMTP send failed for ${to}. Retrying once with a fresh transport.`);
      this.transporter = this.createTransporter();
      if (!this.transporter) {
        throw firstError;
      }
      await this.transporter.sendMail({ from, to, subject, html });
    }
  }

  /** Platform path: Resend first, SMTP second, else log in dev. */
  private async sendPlatformEmail(
    to: string,
    subject: string,
    html: string,
  ): Promise<void> {
    const resend = this.platformResendConfig();
    if (resend) {
      try {
        await this.sendViaResend(resend.apiKey, resend.from, to, subject, html);
        return;
      } catch (resendError) {
        if (!this.transporter) throw resendError;
        this.logger.warn(
          `Platform Resend failed for ${to}; falling back to SMTP. ${
            resendError instanceof Error ? resendError.message : String(resendError)
          }`,
        );
        await this.sendViaSmtp(to, subject, html);
        return;
      }
    }

    if (this.transporter) {
      await this.sendViaSmtp(to, subject, html);
      return;
    }

    this.logger.log(`[DEV EMAIL] To: ${to} | Subject: ${subject}\n${html}`);
  }

  async send(
    to: string,
    subject: string,
    html: string,
    options?: { organizationId?: string },
  ): Promise<void> {
    const organizationId = options?.organizationId?.trim();
    if (organizationId) {
      const connection = await this.prisma.organizationMessagingConnection.findUnique({
        where: {
          organizationId_channel: {
            organizationId,
            channel: RESEND_CHANNEL,
          },
        },
      });

      if (
        connection?.status === CONNECTED &&
        connection.resendApiKey?.trim() &&
        connection.resendFromEmail?.trim()
      ) {
        const fromName = connection.resendFromName?.trim() || 'Slotwise';
        const from = `"${fromName}" <${connection.resendFromEmail.trim()}>`;
        await this.sendViaResend(
          connection.resendApiKey.trim(),
          from,
          to,
          subject,
          html,
        );
        return;
      }
    }

    await this.sendPlatformEmail(to, subject, html);
  }
}
