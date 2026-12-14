import type { Prisma } from '@prisma/client';
import type { CalendarOwner } from './google-oauth-state';

export function connectionWhere(
  owner: CalendarOwner,
  calendarType: 'google' | 'microsoft',
): Prisma.ProviderCalendarConnectionWhereUniqueInput {
  if (owner.kind === 'user') {
    return { userId_calendarType: { userId: owner.id, calendarType } };
  }
  return { providerId_calendarType: { providerId: owner.id, calendarType } };
}

export function connectionCreate(
  owner: CalendarOwner,
  calendarType: 'google' | 'microsoft',
  data: {
    accessToken: string;
    refreshToken: string;
    expiresAt: Date;
    calendarId?: string;
  },
): Prisma.ProviderCalendarConnectionUncheckedCreateInput {
  return {
    ...(owner.kind === 'user' ? { userId: owner.id } : { providerId: owner.id }),
    calendarType,
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    expiresAt: data.expiresAt,
    calendarId: data.calendarId ?? 'primary',
  };
}

export function connectionOwnerFilter(owner: CalendarOwner): {
  userId?: string;
  providerId?: string;
} {
  return owner.kind === 'user' ? { userId: owner.id } : { providerId: owner.id };
}
