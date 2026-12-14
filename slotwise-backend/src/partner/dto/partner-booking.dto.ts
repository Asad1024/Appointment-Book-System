import { Type } from 'class-transformer';
import {
  IsEmail,
  IsISO8601,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/** Query for GET /partner/v1/availability */
export class PartnerAvailabilityQueryDto {
  @IsString()
  @IsNotEmpty()
  providerId!: string;

  @IsUUID()
  serviceId!: string;

  @IsISO8601()
  from!: string;

  @IsISO8601()
  to!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;
}

/** Body for POST /partner/v1/appointments */
export class CreatePartnerAppointmentDto {
  @IsString()
  @IsNotEmpty()
  providerId!: string;

  @IsUUID()
  serviceId!: string;

  @IsISO8601()
  start!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @IsString()
  @MaxLength(200)
  customerName!: string;

  @IsEmail()
  customerEmail!: string;

  @IsNotEmpty()
  @IsString()
  @MinLength(8)
  @MaxLength(20)
  @Matches(/^\+?[\d\s\-()]+$/, {
    message: 'Phone must be a valid number with optional country code (e.g. +971501234567)',
  })
  customerPhone!: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  ref?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  source?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  leadLabel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  campaign?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  meetingLink?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  meetingType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  returnUrl?: string;
}

/** Query for GET .../next-slots */
export class PartnerNextSlotsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;
}
