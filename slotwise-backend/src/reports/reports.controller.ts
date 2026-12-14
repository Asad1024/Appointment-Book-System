import {
  Controller,
  ForbiddenException,
  Get,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@pkg/shared-types';
import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

const REPORT_ROLES = [
  UserRole.ORG_ADMIN,
  UserRole.SUPER_ADMIN,
  UserRole.LOCATION_MANAGER,
  UserRole.PROVIDER,
] as const;

type ReportUser = {
  orgId: string;
  role: string;
  providerId?: string | null;
};

@ApiTags('reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('reports')
export class ReportsController {
  constructor(private reports: ReportsService) {}

  private filterQuery(query: {
    startDate?: string;
    endDate?: string;
    dateFrom?: string;
    dateTo?: string;
    locationId?: string;
    providerId?: string;
    status?: string;
  }) {
    return {
      startDate: query.startDate,
      endDate: query.endDate,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
      locationId: query.locationId,
      providerId: query.providerId,
      status: query.status,
    };
  }

  /** Providers are hard-scoped to their own profile; cannot query other staff. */
  private scopedFilters(
    user: ReportUser,
    query: {
      startDate?: string;
      endDate?: string;
      dateFrom?: string;
      dateTo?: string;
      locationId?: string;
      providerId?: string;
      status?: string;
    },
  ) {
    const filters = this.filterQuery(query);
    if (user.role === UserRole.PROVIDER) {
      const providerId = user.providerId?.trim();
      if (!providerId) {
        throw new ForbiddenException('No provider profile linked to this account');
      }
      return { ...filters, providerId, locationId: undefined };
    }
    return filters;
  }

  @Roles(...REPORT_ROLES)
  @Get('summary')
  summary(
    @Req() req: { user: ReportUser },
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('locationId') locationId?: string,
    @Query('providerId') providerId?: string,
    @Query('status') status?: string,
  ) {
    return this.reports.summary(
      req.user.orgId,
      this.scopedFilters(req.user, {
        startDate,
        endDate,
        dateFrom,
        dateTo,
        locationId,
        providerId,
        status,
      }),
    );
  }

  @Roles(...REPORT_ROLES)
  @Get('ops-visibility')
  opsVisibility(
    @Req() req: { user: ReportUser },
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('locationId') locationId?: string,
    @Query('providerId') providerId?: string,
  ) {
    return this.reports.opsVisibility(
      req.user.orgId,
      this.scopedFilters(req.user, {
        startDate,
        endDate,
        dateFrom,
        dateTo,
        locationId,
        providerId,
      }),
    );
  }

  @Roles(UserRole.ORG_ADMIN, UserRole.SUPER_ADMIN, UserRole.LOCATION_MANAGER)
  @Get('by-provider')
  byProvider(
    @Req() req: { user: ReportUser },
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('locationId') locationId?: string,
    @Query('status') status?: string,
  ) {
    return this.reports.byProvider(
      req.user.orgId,
      this.scopedFilters(req.user, {
        startDate,
        endDate,
        dateFrom,
        dateTo,
        locationId,
        status,
      }),
    );
  }

  @Roles(...REPORT_ROLES)
  @Get('by-day')
  byDay(
    @Req() req: { user: ReportUser },
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('locationId') locationId?: string,
    @Query('providerId') providerId?: string,
  ) {
    return this.reports.byDay(
      req.user.orgId,
      this.scopedFilters(req.user, {
        startDate,
        endDate,
        dateFrom,
        dateTo,
        locationId,
        providerId,
      }),
    );
  }

  @Roles(...REPORT_ROLES)
  @Get('by-service')
  byService(
    @Req() req: { user: ReportUser },
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('locationId') locationId?: string,
    @Query('providerId') providerId?: string,
  ) {
    return this.reports.byService(
      req.user.orgId,
      this.scopedFilters(req.user, {
        startDate,
        endDate,
        dateFrom,
        dateTo,
        locationId,
        providerId,
      }),
    );
  }

  @Roles(...REPORT_ROLES)
  @Get('peak-hours')
  peakHours(
    @Req() req: { user: ReportUser },
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('locationId') locationId?: string,
    @Query('providerId') providerId?: string,
  ) {
    return this.reports.peakHours(
      req.user.orgId,
      this.scopedFilters(req.user, {
        startDate,
        endDate,
        dateFrom,
        dateTo,
        locationId,
        providerId,
      }),
    );
  }
}
