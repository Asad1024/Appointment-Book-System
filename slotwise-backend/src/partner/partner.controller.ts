import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiHeader, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/public.decorator';
import { CreatePartnerBookingLinkDto } from './dto/create-booking-link.dto';
import { CreatePartnerBookingSessionDto } from './dto/create-booking-session.dto';
import {
  CreatePartnerAppointmentDto,
  PartnerAvailabilityQueryDto,
  PartnerNextSlotsQueryDto,
} from './dto/partner-booking.dto';
import { PartnerApiKeyGuard, type PartnerAuthContext } from './partner-api-key.guard';
import { PartnerService } from './partner.service';

@ApiTags('partner')
@ApiSecurity('api-key')
@Public()
@UseGuards(PartnerApiKeyGuard)
@Controller('partner/v1')
export class PartnerController {
  constructor(private partner: PartnerService) {}

  @Get('bootstrap')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  bootstrap(@Req() req: { partner: PartnerAuthContext }) {
    return this.partner.bootstrap(req.partner);
  }

  @Get('availability')
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  listAvailability(
    @Req() req: { partner: PartnerAuthContext },
    @Query() query: PartnerAvailabilityQueryDto,
  ) {
    return this.partner.listAvailability(req.partner, query);
  }

  @Get('providers/:providerId/services/:serviceId/next-slots')
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  listNextSlots(
    @Req() req: { partner: PartnerAuthContext },
    @Param('providerId') providerId: string,
    @Param('serviceId') serviceId: string,
    @Query() query: PartnerNextSlotsQueryDto,
  ) {
    return this.partner.listNextSlots(
      req.partner,
      providerId,
      serviceId,
      query.limit ?? 5,
      query.timezone,
    );
  }

  @Post('appointments')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  createAppointment(
    @Req() req: { partner: PartnerAuthContext },
    @Body() dto: CreatePartnerAppointmentDto,
  ) {
    return this.partner.createAppointment(req.partner, dto);
  }

  @Post('booking-sessions')
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  createBookingSession(
    @Req() req: { partner: PartnerAuthContext },
    @Body() dto: CreatePartnerBookingSessionDto,
  ) {
    return this.partner.createBookingSession(req.partner, dto);
  }

  @Post('booking-links')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiHeader({ name: 'X-API-Key', required: false })
  createBookingLink(
    @Req() req: { partner: PartnerAuthContext },
    @Body() dto: CreatePartnerBookingLinkDto,
  ) {
    return this.partner.createBookingLink(req.partner, dto);
  }

  @Get('booking-link-options')
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  listBookingLinkOptions(
    @Req() req: { partner: PartnerAuthContext },
    @Query('locationId') locationId: string,
  ) {
    return this.partner.listBookingLinkOptions(req.partner, locationId);
  }

  @Get('appointments/:appointmentId')
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  getAppointment(
    @Req() req: { partner: PartnerAuthContext },
    @Param('appointmentId') appointmentId: string,
  ) {
    return this.partner.getAppointment(req.partner, appointmentId);
  }
}
