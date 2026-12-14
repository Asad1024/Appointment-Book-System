import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { chargeAmountCents, normalizeBookingCurrency, PaymentStatus } from '@pkg/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { IntakeValidationService } from '../appointments/intake-validation.service';
import type { IntakeResponseInput } from '../appointments/intake-validation.service';
import { buildTenantBookingRootUrl } from '../common/booking-link.util';
import { StripeService } from './stripe.service';
import type { BookingCheckoutDto } from './dto/booking-checkout.dto';

export type PaymentCheckResult =
  | { required: false }
  | {
      required: true;
      paymentIntentId: string;
      amountPaidCents: number;
      waived?: boolean;
      paymentStatus?: string;
      balanceDueCents?: number;
    };

function bookingPaymentsEnabled(): boolean {
  return process.env.BOOKING_PAYMENTS_ENABLED === 'true';
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private prisma: PrismaService,
    private stripe: StripeService,
    private intakeValidation: IntakeValidationService,
  ) {}

  private parseIntakeJson(raw?: string): IntakeResponseInput[] | undefined {
    if (!raw?.trim()) return undefined;
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) {
        throw new BadRequestException('Invalid intake responses');
      }
      return parsed as IntakeResponseInput[];
    } catch (e) {
      if (e instanceof BadRequestException) throw e;
      throw new BadRequestException('Invalid intake responses');
    }
  }

  isEnabled(): boolean {
    return this.stripe.isEnabled();
  }

  /** Checkout redirect flow — no publishable key required on the client. */
  usesHostedCheckout(): boolean {
    return this.stripe.isEnabled();
  }

  async createBookingCheckout(dto: BookingCheckoutDto) {
    const service = await this.prisma.service.findFirst({
      where: { id: dto.serviceId, locationId: dto.locationId, isActive: true, archivedAt: null },
      include: {
        location: { include: { organization: { select: { bookingCurrency: true } } } },
      },
    });
    if (!service) throw new NotFoundException('Service not found');

    const bookingCurrency = normalizeBookingCurrency(
      service.location.organization.bookingCurrency,
    );
    const collectDepositOnly = Boolean(service.depositRequired && (service.depositCents ?? 0) > 0);
    const charge = chargeAmountCents({
      priceCents: service.priceCents,
      depositCents: service.depositCents,
      collectDepositOnly,
    });
    const amount = charge.amountCents;
    if (!bookingPaymentsEnabled() || amount <= 0) {
      return {
        required: false as const,
        amountCents: 0,
        paymentStatus: PaymentStatus.NOT_REQUIRED,
      };
    }

    const intakeResponses = this.parseIntakeJson(dto.intakeResponses);
    await this.intakeValidation.validateAndPrepare(dto.serviceId, intakeResponses);

    const price = service.priceCents ?? 0;
    const balanceDueCents =
      charge.paymentStatus === PaymentStatus.DEPOSIT_PAID
        ? Math.max(0, price - amount)
        : 0;
    const serviceLabel =
      balanceDueCents > 0 ? `${service.name} (deposit)` : service.name;

    if (!this.stripe.isEnabled()) {
      return {
        required: true as const,
        amountCents: amount,
        paymentStatus: charge.paymentStatus,
        balanceDueCents,
        depositOnly: collectDepositOnly,
        devMode: true as const,
        url: null,
      };
    }

    const webUrl = process.env.WEB_URL ?? 'http://localhost:3002';
    const bookingRoot = dto.org
      ? buildTenantBookingRootUrl(webUrl, dto.org)
      : `${webUrl.replace(/\/$/, '')}/book`;
    // Keep org query/subdomain; append session_id with raw Stripe template braces.
    const successUrl = (() => {
      const url = new URL(bookingRoot);
      url.pathname = '/book/complete';
      url.searchParams.delete('session_id');
      const withoutHash = url.toString().split('#')[0]!;
      const joiner = withoutHash.includes('?') ? '&' : '?';
      return `${withoutHash}${joiner}session_id={CHECKOUT_SESSION_ID}`;
    })();
    const url = await this.stripe.createBookingCheckoutSession({
      amountCents: amount,
      currency: bookingCurrency,
      serviceName: serviceLabel,
      customerEmail: dto.customerEmail,
      successUrl,
      cancelUrl: bookingRoot,
      metadata: {
        locationId: dto.locationId,
        serviceId: dto.serviceId,
        providerId: dto.providerId,
        startUtc: dto.startUtc,
        customerName: dto.customerName.slice(0, 200),
        customerEmail: dto.customerEmail,
        customerPhone: dto.customerPhone.trim(),
        customerTimezone: dto.customerTimezone ?? '',
        idempotencyKey: dto.idempotencyKey,
        product: dto.product ?? '',
        campaign: dto.campaign ?? '',
        source: dto.source ?? 'web',
        returnUrl: (dto.returnUrl ?? '').slice(0, 400),
        metadata: dto.metadata?.slice(0, 400) ?? '',
        intakeResponses: dto.intakeResponses?.slice(0, 4000) ?? '',
        paymentStatus: charge.paymentStatus,
        balanceDueCents: String(balanceDueCents),
        recurrenceFrequency: dto.recurrenceFrequency ?? '',
        recurrenceCount: dto.recurrenceCount ?? '',
      },
    });

    return {
      required: true as const,
      amountCents: amount,
      paymentStatus: charge.paymentStatus,
      balanceDueCents,
      depositOnly: collectDepositOnly,
      url,
    };
  }

  async resolveBookingCheckoutSession(sessionId: string): Promise<{
    paymentIntentId: string;
    amountPaidCents: number;
    metadata: Record<string, string>;
  }> {
    if (!this.stripe.isEnabled()) {
      throw new BadRequestException('Stripe is not configured');
    }

    const session = await this.stripe.retrieveCheckoutSession(sessionId);
    if (session.metadata?.bookingType !== 'appointment') {
      throw new BadRequestException('Invalid checkout session');
    }
    if (session.payment_status !== 'paid') {
      throw new BadRequestException('Payment has not been completed');
    }

    const paymentIntentId =
      typeof session.payment_intent === 'string'
        ? session.payment_intent
        : session.payment_intent?.id;
    if (!paymentIntentId) {
      throw new BadRequestException('Checkout session has no payment');
    }

    const amountPaidCents = session.amount_total ?? 0;
    const metadata: Record<string, string> = {};
    for (const [k, v] of Object.entries(session.metadata ?? {})) {
      if (typeof v === 'string') metadata[k] = v;
    }

    return { paymentIntentId, amountPaidCents, metadata };
  }

  async assertPaymentForBooking(
    serviceId: string,
    locationId: string,
    paymentIntentId?: string,
  ): Promise<PaymentCheckResult> {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, locationId, isActive: true, archivedAt: null },
    });
    if (!service) throw new NotFoundException('Service not found');

    const collectDepositOnly = Boolean(service.depositRequired && (service.depositCents ?? 0) > 0);
    const charge = chargeAmountCents({
      priceCents: service.priceCents,
      depositCents: service.depositCents,
      collectDepositOnly,
    });
    const amount = charge.amountCents;
    if (!bookingPaymentsEnabled() || amount <= 0) return { required: false };

    const client = this.stripe.getClient();
    if (!client) {
      if (process.env.NODE_ENV === 'production') {
        throw new BadRequestException('Online payment is required but Stripe is not configured');
      }
      this.logger.warn(`Payment waived in dev for service ${serviceId}`);
      return {
        required: true,
        paymentIntentId: paymentIntentId ?? 'dev_waived',
        amountPaidCents: amount,
        waived: true,
        paymentStatus: charge.paymentStatus,
        balanceDueCents:
          charge.paymentStatus === PaymentStatus.DEPOSIT_PAID
            ? Math.max(0, (service.priceCents ?? 0) - amount)
            : 0,
      };
    }

    if (!paymentIntentId) {
      throw new BadRequestException('Payment is required for this service');
    }

    const existing = await this.prisma.appointment.findFirst({
      where: { stripePaymentIntentId: paymentIntentId },
    });
    if (existing) {
      throw new BadRequestException('This payment was already used for a booking');
    }

    const intent = await client.paymentIntents.retrieve(paymentIntentId);
    if (intent.status !== 'succeeded') {
      throw new BadRequestException('Payment has not been completed');
    }
    if (intent.amount !== amount) {
      throw new BadRequestException('Payment amount does not match required charge');
    }
    const meta = intent.metadata;
    if (meta.serviceId && meta.serviceId !== serviceId) {
      throw new BadRequestException('Payment does not match this service');
    }

    return {
      required: true,
      paymentIntentId,
      amountPaidCents: amount,
      paymentStatus: charge.paymentStatus,
      balanceDueCents:
        charge.paymentStatus === PaymentStatus.DEPOSIT_PAID
          ? Math.max(0, (service.priceCents ?? 0) - amount)
          : 0,
    };
  }

  /**
   * After marking an appointment no-show: charge remaining balance and/or
   * service no-show fee via Stripe Checkout link emailed/returned to staff.
   */
  async createNoShowFeeCheckout(appointmentId: string, organizationId: string) {
    const appt = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, organizationId },
      include: {
        service: true,
        customer: true,
        location: { include: { organization: { select: { bookingCurrency: true, slug: true } } } },
      },
    });
    if (!appt) throw new NotFoundException('Appointment not found');
    if (appt.status !== 'no_show') {
      throw new BadRequestException('No-show fee applies only after marking no-show');
    }
    if (appt.noShowFeeStatus === 'paid') {
      return {
        required: false as const,
        reason: 'already_paid',
        noShowFeeCents: appt.noShowFeeCents ?? 0,
        checkoutUrl: appt.noShowFeeCheckoutUrl,
      };
    }

    // Reuse an existing pending Checkout session instead of minting duplicates.
    if (appt.noShowFeeStatus === 'pending' && appt.noShowFeeCheckoutUrl) {
      return {
        required: true as const,
        noShowFeeCents: appt.noShowFeeCents ?? 0,
        checkoutUrl: appt.noShowFeeCheckoutUrl,
        reused: true as const,
      };
    }

    const balanceDue = Math.max(0, appt.balanceDueCents ?? 0);
    const serviceFee = Math.max(0, appt.service.noShowFeeCents ?? 0);
    const feeCents = balanceDue + serviceFee;
    if (feeCents <= 0) {
      await this.prisma.appointment.update({
        where: { id: appt.id },
        data: { noShowFeeCents: 0, noShowFeeStatus: 'not_applicable' },
      });
      return { required: false as const, reason: 'no_fee', noShowFeeCents: 0 };
    }

    if (!bookingPaymentsEnabled()) {
      await this.prisma.appointment.update({
        where: { id: appt.id },
        data: {
          noShowFeeCents: feeCents,
          noShowFeeStatus: 'pending',
        },
      });
      return {
        required: true as const,
        noShowFeeCents: feeCents,
        checkoutUrl: null as string | null,
        pendingOffline: true as const,
      };
    }

    if (!this.stripe.isEnabled()) {
      await this.prisma.appointment.update({
        where: { id: appt.id },
        data: {
          noShowFeeCents: feeCents,
          noShowFeeStatus: process.env.NODE_ENV === 'production' ? 'failed' : 'waived',
        },
      });
      return {
        required: true as const,
        noShowFeeCents: feeCents,
        checkoutUrl: null as string | null,
        waived: process.env.NODE_ENV !== 'production',
      };
    }

    const currency = normalizeBookingCurrency(appt.location.organization.bookingCurrency);
    const webUrl = process.env.WEB_URL ?? 'http://localhost:3002';
    const manageUrl = `${webUrl.replace(/\/$/, '')}/manage/${appt.manageToken}`;
    const labelParts = [
      serviceFee > 0 ? 'No-show fee' : null,
      balanceDue > 0 ? 'Remaining balance' : null,
    ].filter(Boolean);
    const session = await this.stripe.createPaymentCheckoutSession({
      amountCents: feeCents,
      currency,
      serviceName: `${appt.service.name} (${labelParts.join(' + ')})`,
      customerEmail: appt.customer.email,
      successUrl: `${manageUrl}?noShowFee=paid`,
      cancelUrl: `${manageUrl}?noShowFee=cancelled`,
      metadata: {
        bookingType: 'no_show_fee',
        appointmentId: appt.id,
        organizationId,
        balanceDueCents: String(balanceDue),
        serviceFeeCents: String(serviceFee),
      },
    });

    await this.prisma.appointment.update({
      where: { id: appt.id },
      data: {
        noShowFeeCents: feeCents,
        noShowFeeStatus: 'pending',
        noShowFeeCheckoutUrl: session.url,
        noShowFeeSessionId: session.id,
      },
    });

    return {
      required: true as const,
      noShowFeeCents: feeCents,
      checkoutUrl: session.url,
    };
  }

  async markNoShowFeePaid(appointmentId: string, sessionId: string) {
    const appt = await this.prisma.appointment.findFirst({
      where: { id: appointmentId },
    });
    if (!appt) {
      this.logger.warn(`No-show fee paid for unknown appointment ${appointmentId}`);
      return;
    }
    if (
      appt.noShowFeeSessionId &&
      appt.noShowFeeSessionId !== sessionId
    ) {
      this.logger.warn(
        `No-show fee session mismatch for ${appointmentId}: expected ${appt.noShowFeeSessionId}, got ${sessionId}`,
      );
      return;
    }
    if (appt.noShowFeeStatus === 'paid') return;

    await this.prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        noShowFeeStatus: 'paid',
        noShowFeeSessionId: sessionId,
        balanceDueCents: 0,
        paymentStatus:
          appt.paymentStatus === 'deposit_paid' || appt.paymentStatus === 'balance_due'
            ? 'paid'
            : appt.paymentStatus,
      },
    });
  }
}
