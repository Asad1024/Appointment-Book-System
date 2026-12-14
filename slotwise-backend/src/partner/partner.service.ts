import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DateTime } from 'luxon';
import { AppointmentSource } from '@pkg/shared-types';
import { AppointmentsService } from '../appointments/appointments.service';
import { AvailabilityService } from '../availability/availability.service';
import { buildPublicBookingEventUrl, buildShortBookingSessionUrl } from '../common/booking-link.util';
import {
  appointmentPartnerViewLinks,
  buildAppointmentWebhookPayload,
} from '../integration/appointment-webhook-payload';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePartnerBookingLinkDto } from './dto/create-booking-link.dto';
import { CreatePartnerBookingSessionDto } from './dto/create-booking-session.dto';
import type {
  CreatePartnerAppointmentDto,
  PartnerAvailabilityQueryDto,
} from './dto/partner-booking.dto';
import type { PartnerAuthContext } from './partner-api-key.guard';
import {
  generatePartnerSessionToken,
  partnerSessionExpiresAt,
} from './partner-booking-session.util';

@Injectable()
export class PartnerService {
  constructor(
    private prisma: PrismaService,
    private availability: AvailabilityService,
    private appointments: AppointmentsService,
  ) {}

  /** Leads Reach / partner connect — org metadata + all bookable service/provider pairs. */
  async bootstrap(partner: PartnerAuthContext) {
    const org = await this.prisma.organization.findUnique({
      where: { id: partner.organizationId },
      select: { slug: true, name: true },
    });
    if (!org) throw new NotFoundException('Organization not found');

    const links = await this.prisma.serviceProvider.findMany({
      where: {
        service: {
          organizationId: partner.organizationId,
          isActive: true,
          archivedAt: null,
        },
        provider: {
          organizationId: partner.organizationId,
          isActive: true,
          archivedAt: null,
        },
      },
      include: {
        service: {
          select: {
            id: true,
            name: true,
            locationId: true,
            durationMinutes: true,
          },
        },
        provider: { select: { id: true, name: true, locationId: true } },
      },
      orderBy: [{ service: { name: 'asc' } }, { provider: { name: 'asc' } }],
    });

    const pairs = links
      .filter((l) => l.service.locationId === l.provider.locationId)
      .map((l) => ({
        serviceId: l.service.id,
        serviceName: l.service.name,
        providerId: l.provider.id,
        providerName: l.provider.name,
        locationId: l.service.locationId,
        durationMinutes: l.service.durationMinutes,
      }));

    return {
      orgSlug: org.slug,
      orgName: org.name,
      organization: { slug: org.slug, name: org.name },
      pairs,
    };
  }

  private async assertServiceProviderPair(
    organizationId: string,
    serviceId: string,
    providerId: string,
  ) {
    const service = await this.prisma.service.findFirst({
      where: {
        id: serviceId,
        organizationId,
        isActive: true,
        archivedAt: null,
      },
    });
    if (!service) throw new NotFoundException('Service not found');

    const provider = await this.prisma.provider.findFirst({
      where: {
        id: providerId,
        organizationId,
        locationId: service.locationId,
        isActive: true,
        archivedAt: null,
      },
    });
    if (!provider) throw new NotFoundException('Provider not found');

    const link = await this.prisma.serviceProvider.findFirst({
      where: { serviceId: service.id, providerId: provider.id },
    });
    if (!link) {
      throw new BadRequestException('Provider is not assigned to this service');
    }

    const location = await this.prisma.location.findFirst({
      where: { id: service.locationId, organizationId },
    });
    if (!location) throw new NotFoundException('Location not found');

    return { service, provider, location };
  }

  private formatSlotInZone(isoUtc: string, timezone: string): string {
    const dt = DateTime.fromISO(isoUtc, { zone: 'utc' }).setZone(timezone);
    if (!dt.isValid) return isoUtc;
    return dt.toISO({ suppressMilliseconds: true }) ?? isoUtc;
  }

  private parseRange(fromRaw: string, toRaw: string) {
    const from = DateTime.fromISO(fromRaw, { setZone: true });
    const to = DateTime.fromISO(toRaw, { setZone: true });
    if (!from.isValid || !to.isValid) {
      throw new BadRequestException('from and to must be valid ISO datetimes');
    }
    if (to <= from) {
      throw new BadRequestException('to must be after from');
    }
    const maxDays = 62;
    if (to.diff(from, 'days').days > maxDays) {
      throw new BadRequestException(`Date range cannot exceed ${maxDays} days`);
    }
    return { from, to };
  }

  /** GET /partner/v1/availability — free bookable slots for AI SDR. */
  async listAvailability(partner: PartnerAuthContext, query: PartnerAvailabilityQueryDto) {
    const { service, provider, location } = await this.assertServiceProviderPair(
      partner.organizationId,
      query.serviceId,
      query.providerId,
    );

    const { from, to } = this.parseRange(query.from, query.to);
    const displayTz = query.timezone?.trim() || location.timezone;
    const fromDate = from.setZone(location.timezone).toISODate();
    const toInclusive = to.minus({ milliseconds: 1 }).setZone(location.timezone);
    const toDate = toInclusive.toISODate();
    if (!fromDate || !toDate) {
      throw new BadRequestException('Invalid date range');
    }

    const { slots } = await this.availability.getSlots({
      locationId: location.id,
      serviceId: service.id,
      providerId: provider.id,
      fromDate,
      toDate,
    });

    const fromMs = from.toUTC().toMillis();
    const toMs = to.toUTC().toMillis();
    const free = slots
      .filter((s) => s.status === 'available')
      .filter((s) => {
        const startMs = DateTime.fromISO(s.startUtc, { zone: 'utc' }).toMillis();
        return startMs >= fromMs && startMs < toMs;
      })
      .map((s) => ({
        start: this.formatSlotInZone(s.startUtc, displayTz),
        end: this.formatSlotInZone(s.endUtc, displayTz),
        providerId: provider.id,
        serviceId: service.id,
      }));

    return {
      providerId: provider.id,
      serviceId: service.id,
      timezone: displayTz,
      slots: free,
    };
  }

  /** GET /partner/v1/providers/:providerId/services/:serviceId/next-slots */
  async listNextSlots(
    partner: PartnerAuthContext,
    providerId: string,
    serviceId: string,
    limit = 5,
    timezone?: string,
  ) {
    const { service, provider, location } = await this.assertServiceProviderPair(
      partner.organizationId,
      serviceId,
      providerId,
    );

    const displayTz = timezone?.trim() || location.timezone;
    const take = Math.min(Math.max(limit || 5, 1), 20);
    const collected: Array<{
      start: string;
      end: string;
      providerId: string;
      serviceId: string;
    }> = [];

    let cursor = DateTime.now().setZone(location.timezone).startOf('day');
    for (let day = 0; day < 28 && collected.length < take; day++) {
      const fromDate = cursor.toISODate();
      if (!fromDate) break;
      const { slots } = await this.availability.getSlots({
        locationId: location.id,
        serviceId: service.id,
        providerId: provider.id,
        fromDate,
        toDate: fromDate,
      });
      for (const s of slots) {
        if (s.status !== 'available') continue;
        const startMs = DateTime.fromISO(s.startUtc, { zone: 'utc' }).toMillis();
        if (startMs < Date.now()) continue;
        collected.push({
          start: this.formatSlotInZone(s.startUtc, displayTz),
          end: this.formatSlotInZone(s.endUtc, displayTz),
          providerId: provider.id,
          serviceId: service.id,
        });
        if (collected.length >= take) break;
      }
      cursor = cursor.plus({ days: 1 });
    }

    return {
      providerId: provider.id,
      serviceId: service.id,
      timezone: displayTz,
      slots: collected,
    };
  }

  /** POST /partner/v1/appointments — server-side book for conversational AI. */
  async createAppointment(partner: PartnerAuthContext, dto: CreatePartnerAppointmentDto) {
    const { service, provider, location } = await this.assertServiceProviderPair(
      partner.organizationId,
      dto.serviceId,
      dto.providerId,
    );

    const start = DateTime.fromISO(dto.start, { setZone: true });
    if (!start.isValid) {
      throw new BadRequestException('start must be a valid ISO datetime');
    }

    const customerTimezone =
      dto.timezone?.trim() || start.zoneName || location.timezone;

    const metadata: Record<string, string> = {};
    if (dto.ref?.trim()) metadata.ref = dto.ref.trim().slice(0, 128);
    if (dto.leadLabel?.trim()) metadata.leadLabel = dto.leadLabel.trim().slice(0, 200);

    const booked = await this.appointments.book(
      {
        serviceId: service.id,
        providerId: provider.id,
        locationId: location.id,
        startUtc: start.toUTC().toISO() ?? dto.start,
        customerName: dto.customerName.trim(),
        customerEmail: dto.customerEmail.trim().toLowerCase(),
        customerPhone: dto.customerPhone.trim(),
        notes: dto.notes?.trim(),
        meetingLink: dto.meetingLink?.trim(),
        meetingType: dto.meetingType?.trim(),
        campaign: dto.campaign?.trim(),
        source: dto.source?.trim() || 'leadsreach',
        returnUrl: dto.returnUrl?.trim(),
        customerTimezone,
        metadata: Object.keys(metadata).length ? JSON.stringify(metadata) : undefined,
      },
      AppointmentSource.API,
    );

    const appt = await this.prisma.appointment.findFirst({
      where: { id: booked.id, organizationId: partner.organizationId },
      include: {
        customer: { select: { email: true, name: true } },
        service: { select: { name: true } },
        provider: { select: { name: true } },
      },
    });
    if (!appt) throw new NotFoundException('Appointment not found after booking');

    const displayTz = customerTimezone;
    const viewLinks = appointmentPartnerViewLinks(appt.manageToken, appt.id);

    return {
      id: appt.id,
      status: appt.status === 'confirmed' ? 'booked' : appt.status,
      start: this.formatSlotInZone(appt.startUtc.toISOString(), displayTz),
      end: this.formatSlotInZone(appt.endUtc.toISOString(), displayTz),
      providerId: appt.providerId,
      serviceId: appt.serviceId,
      manageUrl: viewLinks.manageUrl,
      viewUrl: viewLinks.viewUrl,
      meetingLink: appt.meetingLink ?? null,
    };
  }

  async createBookingSession(partner: PartnerAuthContext, dto: CreatePartnerBookingSessionDto) {
    if (dto.serviceId && !dto.providerId) {
      throw new BadRequestException('providerId is required when serviceId is set');
    }
    if (dto.providerId && !dto.serviceId) {
      throw new BadRequestException('serviceId is required when providerId is set');
    }
    if (dto.serviceId && dto.providerId) {
      await this.assertServiceProviderPair(
        partner.organizationId,
        dto.serviceId,
        dto.providerId,
      );
    }

    const token = generatePartnerSessionToken();
    const expiresAt = partnerSessionExpiresAt(15);
    const session = await this.prisma.partnerBookingSession.create({
      data: {
        token,
        organizationId: partner.organizationId,
        expiresAt,
        ref: dto.ref.slice(0, 128),
        returnUrl: dto.returnUrl.slice(0, 2000),
        source: dto.source?.slice(0, 64) ?? 'partner',
        campaign: dto.campaign?.slice(0, 64),
        customerName: dto.customerName?.slice(0, 200),
        customerEmail: dto.customerEmail?.slice(0, 320),
        customerPhone: dto.customerPhone?.trim().slice(0, 20),
        serviceId: dto.serviceId,
        providerId: dto.providerId,
        leadLabel: dto.leadLabel?.slice(0, 200),
        meetingLink: dto.meetingLink?.trim().slice(0, 500),
        meetingType: dto.meetingType?.trim().slice(0, 120),
      },
    });

    const webUrl = process.env.WEB_URL ?? 'http://localhost:3002';
    return {
      sessionId: session.id,
      token: session.token,
      url: buildShortBookingSessionUrl(webUrl, session.token),
      expiresAt: expiresAt.toISOString(),
      mode: dto.serviceId && dto.providerId ? ('calendar' as const) : ('picker' as const),
    };
  }

  async resolveBookingSession(token: string) {
    const session = await this.prisma.partnerBookingSession.findUnique({
      where: { token },
      include: {
        organization: { select: { slug: true, name: true, logoUrl: true, primaryColor: true } },
      },
    });
    if (!session) throw new NotFoundException('Booking session not found or expired');
    if (session.expiresAt < new Date()) {
      throw new BadRequestException('Booking session has expired');
    }

    const hasPair = Boolean(session.serviceId && session.providerId);
    return {
      sessionId: session.id,
      orgSlug: session.organization.slug,
      orgName: session.organization.name,
      branding: {
        logoUrl: session.organization.logoUrl,
        primaryColor: session.organization.primaryColor ?? '#4f46e5',
      },
      mode: hasPair ? ('calendar' as const) : ('picker' as const),
      ref: session.ref,
      returnUrl: session.returnUrl,
      source: session.source,
      campaign: session.campaign,
      leadLabel: session.leadLabel,
      customerName: session.customerName,
      customerEmail: session.customerEmail,
      customerPhone: session.customerPhone,
      serviceId: session.serviceId,
      providerId: session.providerId,
      meetingLink: session.meetingLink,
      meetingType: session.meetingType,
      expiresAt: session.expiresAt.toISOString(),
    };
  }

  async createBookingLink(partner: PartnerAuthContext, dto: CreatePartnerBookingLinkDto) {
    const org = await this.prisma.organization.findUnique({
      where: { id: partner.organizationId },
      select: { slug: true },
    });
    if (!org) throw new NotFoundException('Organization not found');

    const { service, provider } = await this.assertServiceProviderPair(
      partner.organizationId,
      dto.serviceId,
      dto.providerId,
    );

    const webUrl = process.env.WEB_URL ?? 'http://localhost:3002';
    const url = buildPublicBookingEventUrl(webUrl, {
      orgSlug: org.slug,
      serviceId: service.id,
      providerId: provider.id,
      providerSlug: provider.slug,
      serviceSlug: service.slug,
      source: dto.source ?? 'api',
      campaign: dto.campaign,
      product: service.productKey ?? undefined,
      returnUrl: dto.returnUrl,
      ref: dto.ref,
    });

    return {
      url,
      orgSlug: org.slug,
      serviceId: service.id,
      providerId: provider.id,
      serviceSlug: service.slug,
      providerSlug: provider.slug,
      serviceName: service.name,
      providerName: provider.name,
      durationMinutes: service.durationMinutes,
    };
  }

  /** Partner CRM — resolve view links for an appointment (same fields as webhook `data`). */
  async getAppointment(partner: PartnerAuthContext, appointmentId: string) {
    const appt = await this.prisma.appointment.findFirst({
      where: {
        id: appointmentId,
        organizationId: partner.organizationId,
      },
      include: {
        customer: { select: { email: true, name: true } },
        service: { select: { name: true } },
        provider: { select: { name: true } },
      },
    });
    if (!appt) throw new NotFoundException('Appointment not found');

    return buildAppointmentWebhookPayload(appt);
  }

  async listBookingLinkOptions(partner: PartnerAuthContext, locationId: string) {
    const location = await this.prisma.location.findFirst({
      where: { id: locationId, organizationId: partner.organizationId },
    });
    if (!location) throw new NotFoundException('Location not found');

    const links = await this.prisma.serviceProvider.findMany({
      where: {
        service: {
          locationId,
          organizationId: partner.organizationId,
          isActive: true,
          archivedAt: null,
        },
        provider: {
          locationId,
          isActive: true,
          archivedAt: null,
        },
      },
      include: {
        service: {
          select: {
            id: true,
            name: true,
            slug: true,
            durationMinutes: true,
            productKey: true,
          },
        },
        provider: { select: { id: true, name: true, slug: true } },
      },
      orderBy: [{ service: { name: 'asc' } }, { provider: { name: 'asc' } }],
    });

    return {
      orgSlug: partner.orgSlug,
      locationId,
      pairs: links.map((l) => ({
        serviceId: l.service.id,
        serviceName: l.service.name,
        serviceSlug: l.service.slug,
        durationMinutes: l.service.durationMinutes,
        productKey: l.service.productKey,
        providerId: l.provider.id,
        providerName: l.provider.name,
        providerSlug: l.provider.slug,
      })),
    };
  }
}
