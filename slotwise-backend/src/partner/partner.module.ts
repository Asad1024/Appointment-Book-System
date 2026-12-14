import { Module } from '@nestjs/common';
import { AppointmentsModule } from '../appointments/appointments.module';
import { AvailabilityModule } from '../availability/availability.module';
import { PartnerApiKeysController } from './partner-api-keys.controller';
import { PartnerApiKeysService } from './partner-api-keys.service';
import { PartnerController } from './partner.controller';
import { PartnerSessionsController } from './partner-sessions.controller';
import { PartnerApiKeyGuard } from './partner-api-key.guard';
import { PartnerService } from './partner.service';

@Module({
  imports: [AvailabilityModule, AppointmentsModule],
  controllers: [PartnerController, PartnerSessionsController, PartnerApiKeysController],
  providers: [PartnerService, PartnerApiKeysService, PartnerApiKeyGuard],
  exports: [PartnerApiKeysService],
})
export class PartnerModule {}
