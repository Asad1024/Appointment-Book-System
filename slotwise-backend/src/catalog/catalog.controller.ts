import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@pkg/shared-types';
import { CatalogService } from './catalog.service';
import { IntakeFieldsService } from './intake-fields.service';
import { UnlinkServiceProviderDto } from './dto/unlink-service-provider.dto';
import { SyncProviderServicesDto } from './dto/sync-provider-services.dto';
import { SyncServiceProvidersDto } from './dto/sync-service-providers.dto';
import { CreateStaffBookingSessionDto } from './dto/create-staff-booking-session.dto';
import { Public } from '../auth/public.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

const MANAGER_ROLES = [UserRole.ORG_ADMIN, UserRole.SUPER_ADMIN, UserRole.LOCATION_MANAGER];
const SCHEDULE_ROLES = [...MANAGER_ROLES, UserRole.PROVIDER];

type AuthUser = {
  role: string;
  orgId: string;
  providerId?: string | null;
};

type OrgRequest = { user: { id: string; orgId: string } };

/**
 * Fields a client may set on a service or provider. Anything else in the body
 * (organizationId, locationId, slug, archivedAt, ...) is dropped, so a request
 * cannot move a record to another organization or bypass archiving.
 */
const SERVICE_WRITABLE_FIELDS = [
  'name',
  'description',
  'durationMinutes',
  'bufferBeforeMinutes',
  'bufferAfterMinutes',
  'priceCents',
  'depositCents',
  'depositRequired',
  'noShowFeeCents',
  'requiresApproval',
  'isDefault',
  'isActive',
] as const;
const PROVIDER_WRITABLE_FIELDS = ['name', 'email', 'phone', 'bio', 'isActive'] as const;

function pickFields<K extends string>(
  body: Record<string, unknown> | null | undefined,
  keys: readonly K[],
): Partial<Record<K, unknown>> {
  const out: Partial<Record<K, unknown>> = {};
  if (!body || typeof body !== 'object') return out;
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(body, key)) out[key] = body[key];
  }
  return out;
}

@ApiTags('catalog')
@Controller('catalog')
export class CatalogController {
  constructor(
    private catalog: CatalogService,
    private intakeFields: IntakeFieldsService,
  ) {}

  @Public()
  @Get('locations')
  listLocations(@Query('org') org?: string) {
    return this.catalog.listLocations(org);
  }

  @Public()
  @Get('locations/:locationId/services')
  listServices(
    @Param('locationId') locationId: string,
    @Query('product') product?: string,
  ) {
    return this.catalog.listServices(locationId, product);
  }

  @Public()
  @Get('locations/:locationId/providers')
  listProviders(
    @Param('locationId') locationId: string,
    @Query('serviceId') serviceId?: string,
  ) {
    return this.catalog.listProviders(locationId, serviceId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES, UserRole.PROVIDER)
  @Get('locations/:locationId/calendar-bounds')
  async getLocationCalendarBounds(
    @Req() req: { user: AuthUser },
    @Param('locationId') locationId: string,
  ) {
    await this.catalog.assertCanAccessLocation(req.user, locationId);
    return this.catalog.getLocationCalendarBounds(locationId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES, UserRole.PROVIDER)
  @Get('staff/booking-link-options')
  listBookingLinkOptions(
    @Req() req: { user: AuthUser },
    @Query('locationId') locationId: string,
  ) {
    if (!locationId) {
      throw new ForbiddenException('locationId is required');
    }
    const restrictProviderId =
      req.user.role === UserRole.PROVIDER ? req.user.providerId ?? undefined : undefined;
    if (req.user.role === UserRole.PROVIDER && !restrictProviderId) {
      throw new ForbiddenException('No provider profile linked to this account');
    }
    return this.catalog.listBookingLinkOptions(
      req.user.orgId,
      locationId,
      restrictProviderId,
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES, UserRole.PROVIDER)
  @Post('staff/booking-sessions')
  createStaffBookingSession(
    @Req() req: { user: AuthUser },
    @Body() dto: CreateStaffBookingSessionDto,
  ) {
    return this.catalog.createStaffBookingSession(req.user, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Get('admin/services')
  adminListServices(
    @Req() req: { user: { orgId: string } },
    @Query('locationId') locationId?: string,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.catalog.listAllServices(
      req.user.orgId,
      locationId,
      includeArchived === 'true',
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Get('services/:id')
  async getService(@Req() req: OrgRequest, @Param('id') id: string) {
    await this.catalog.assertServiceInOrg(id, req.user.orgId);
    return this.catalog.getService(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Patch('services/:id')
  async updateService(
    @Req() req: OrgRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    await this.catalog.assertServiceInOrg(id, req.user.orgId);
    return this.catalog.updateService(
      id,
      pickFields(body, SERVICE_WRITABLE_FIELDS) as Parameters<CatalogService['updateService']>[1],
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Delete('services/:id')
  async deleteService(@Req() req: OrgRequest, @Param('id') id: string) {
    await this.catalog.assertServiceInOrg(id, req.user.orgId);
    return this.catalog.archiveService(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Post('services/:id/restore')
  async restoreService(@Req() req: OrgRequest, @Param('id') id: string) {
    await this.catalog.assertServiceInOrg(id, req.user.orgId);
    return this.catalog.restoreService(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ORG_ADMIN, UserRole.SUPER_ADMIN, UserRole.LOCATION_MANAGER)
  @Post('services')
  createService(@Req() req: OrgRequest, @Body() body: Record<string, unknown>) {
    // Organization comes from the session; the location is checked against it.
    return this.catalog.createService({
      ...pickFields(body, [...SERVICE_WRITABLE_FIELDS, 'locationId', 'productKey'] as const),
      organizationId: req.user.orgId,
    } as Parameters<CatalogService['createService']>[0]);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Get('admin/providers')
  adminListProviders(
    @Req() req: { user: { orgId: string } },
    @Query('locationId') locationId?: string,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.catalog.listAllProviders(
      req.user.orgId,
      locationId,
      includeArchived === 'true',
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Get('providers/:id')
  async getProvider(@Req() req: OrgRequest, @Param('id') id: string) {
    await this.catalog.assertProviderInOrg(id, req.user.orgId);
    return this.catalog.getProvider(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Patch('providers/:id')
  async updateProvider(
    @Req() req: OrgRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    await this.catalog.assertProviderInOrg(id, req.user.orgId);
    return this.catalog.updateProvider(
      id,
      pickFields(body, PROVIDER_WRITABLE_FIELDS) as Parameters<CatalogService['updateProvider']>[1],
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Delete('providers/:id')
  async deleteProvider(@Req() req: OrgRequest, @Param('id') id: string) {
    await this.catalog.assertProviderInOrg(id, req.user.orgId);
    return this.catalog.archiveProvider(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Delete('providers/:id/permanent')
  async deleteProviderPermanently(@Req() req: OrgRequest, @Param('id') id: string) {
    await this.catalog.assertProviderInOrg(id, req.user.orgId);
    return this.catalog.hardDeleteProvider(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Post('providers/:id/restore')
  async restoreProvider(@Req() req: OrgRequest, @Param('id') id: string) {
    await this.catalog.assertProviderInOrg(id, req.user.orgId);
    return this.catalog.restoreProvider(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Post('providers/:id/resend-invite')
  resendProviderInvite(
    @Req() req: { user: { id: string; orgId: string } },
    @Param('id') id: string,
    @Body() body: { email?: string | null },
  ) {
    return this.catalog.resendProviderInvite(req.user.orgId, req.user.id, id, body);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ORG_ADMIN, UserRole.SUPER_ADMIN, UserRole.LOCATION_MANAGER)
  @Post('providers')
  createProvider(
    @Req() req: OrgRequest,
    @Body() body: Record<string, unknown>,
  ) {
    // Organization comes from the session; the location is checked against it.
    return this.catalog.createProvider(
      {
        ...pickFields(body, [...PROVIDER_WRITABLE_FIELDS, 'locationId'] as const),
        organizationId: req.user.orgId,
      } as Parameters<CatalogService['createProvider']>[0],
      { invitedById: req.user.id },
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PROVIDER)
  @Get('me/provider')
  getMyProvider(@Req() req: { user: AuthUser }) {
    if (!req.user.providerId) {
      throw new ForbiddenException('No provider profile linked to this account');
    }
    return this.catalog.getProvider(req.user.providerId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PROVIDER)
  @Patch('me/provider')
  updateMyProvider(
    @Req() req: { user: AuthUser },
    @Body() body: { phone?: string | null },
  ) {
    if (!req.user.providerId) {
      throw new ForbiddenException('No provider profile linked to this account');
    }
    return this.catalog.updateMyProvider(req.user.providerId, body);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...SCHEDULE_ROLES)
  @Get('providers/:id/availability')
  async getAvailability(@Req() req: { user: AuthUser }, @Param('id') id: string) {
    await this.catalog.assertCanManageProvider(req.user, id);
    return this.catalog.getAvailability(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...SCHEDULE_ROLES)
  @Get('providers/:id/calendar-bounds')
  async getProviderCalendarBounds(@Req() req: { user: AuthUser }, @Param('id') id: string) {
    await this.catalog.assertCanManageProvider(req.user, id);
    return this.catalog.getProviderCalendarBounds(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...SCHEDULE_ROLES)
  @Put('providers/:id/availability')
  async setAvailability(
    @Req() req: { user: AuthUser },
    @Param('id') id: string,
    @Body() body: { rules: { dayOfWeek: number; startTime: string; endTime: string }[] },
  ) {
    await this.catalog.assertCanManageProvider(req.user, id);
    return this.catalog.setAvailability(id, body.rules ?? []);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...SCHEDULE_ROLES)
  @Get('providers/:id/blocked-times')
  async listBlocked(@Req() req: { user: AuthUser }, @Param('id') id: string) {
    await this.catalog.assertCanManageProvider(req.user, id);
    return this.catalog.listBlockedTimes(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...SCHEDULE_ROLES)
  @Post('providers/:id/blocked-times')
  async addBlocked(
    @Req() req: { user: AuthUser },
    @Param('id') id: string,
    @Body() body: { startUtc: string; endUtc: string; reason?: string },
  ) {
    await this.catalog.assertCanManageProvider(req.user, id);
    return this.catalog.addBlockedTime(id, body);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...SCHEDULE_ROLES)
  @Delete('providers/:id/blocked-times/:btId')
  async removeBlocked(
    @Req() req: { user: AuthUser },
    @Param('id') id: string,
    @Param('btId') btId: string,
  ) {
    await this.catalog.assertCanManageProvider(req.user, id);
    return this.catalog.removeBlockedTime(id, btId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ORG_ADMIN, UserRole.SUPER_ADMIN, UserRole.LOCATION_MANAGER)
  @Post('service-providers')
  async linkServiceProvider(
    @Req() req: OrgRequest,
    @Body() body: { serviceId: string; providerId: string },
  ) {
    await this.catalog.assertServiceInOrg(body.serviceId, req.user.orgId);
    await this.catalog.assertProviderInOrg(body.providerId, req.user.orgId);
    return this.catalog.linkServiceProvider(body.serviceId, body.providerId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ORG_ADMIN, UserRole.SUPER_ADMIN, UserRole.LOCATION_MANAGER)
  @Delete('service-providers')
  async unlinkServiceProvider(@Req() req: OrgRequest, @Body() body: UnlinkServiceProviderDto) {
    await this.catalog.assertServiceInOrg(body.serviceId, req.user.orgId);
    await this.catalog.assertProviderInOrg(body.providerId, req.user.orgId);
    return this.catalog.unlinkServiceProvider(body.serviceId, body.providerId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ORG_ADMIN, UserRole.SUPER_ADMIN, UserRole.LOCATION_MANAGER)
  @Put('services/:serviceId/providers')
  async syncServiceProviders(
    @Req() req: OrgRequest,
    @Param('serviceId') serviceId: string,
    @Body() body: SyncServiceProvidersDto,
  ) {
    // The provider list is validated against this service's location.
    await this.catalog.assertServiceInOrg(serviceId, req.user.orgId);
    return this.catalog.syncServiceProviders(serviceId, body.providerIds ?? []);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Get('providers/:providerId/services')
  async listProviderServices(@Req() req: OrgRequest, @Param('providerId') providerId: string) {
    await this.catalog.assertProviderInOrg(providerId, req.user.orgId);
    return this.catalog.listProviderServices(providerId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ORG_ADMIN, UserRole.SUPER_ADMIN, UserRole.LOCATION_MANAGER)
  @Put('providers/:providerId/services')
  async syncProviderServices(
    @Req() req: OrgRequest,
    @Param('providerId') providerId: string,
    @Body() body: SyncProviderServicesDto,
  ) {
    // The service list is validated against this provider's location.
    await this.catalog.assertProviderInOrg(providerId, req.user.orgId);
    return this.catalog.syncProviderServices(providerId, body.serviceIds ?? []);
  }

  @Public()
  @Get('services/:id/intake-fields')
  listIntakeFields(@Param('id') id: string) {
    return this.intakeFields.listForService(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Post('services/:id/intake-fields')
  createIntakeField(
    @Req() req: { user: { orgId: string } },
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.intakeFields.create(id, req.user.orgId, body as Parameters<IntakeFieldsService['create']>[2]);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Patch('intake-fields/:fieldId')
  updateIntakeField(
    @Req() req: { user: { orgId: string } },
    @Param('fieldId') fieldId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.intakeFields.update(fieldId, req.user.orgId, body as Parameters<IntakeFieldsService['update']>[2]);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Delete('intake-fields/:fieldId')
  deleteIntakeField(
    @Req() req: { user: { orgId: string } },
    @Param('fieldId') fieldId: string,
  ) {
    return this.intakeFields.delete(fieldId, req.user.orgId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...MANAGER_ROLES)
  @Post('services/:id/intake-fields/reorder')
  reorderIntakeFields(
    @Req() req: { user: { orgId: string } },
    @Param('id') id: string,
    @Body() body: { orderedIds: string[] },
  ) {
    return this.intakeFields.reorder(id, req.user.orgId, body.orderedIds ?? []);
  }
}
