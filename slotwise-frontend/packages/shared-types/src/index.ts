export {
  BOOKING_CURRENCIES,
  DEFAULT_BOOKING_CURRENCY,
  bookingCurrencyLabel,
  formatMoneyFromCents,
  getBookingCurrencyMeta,
  normalizeBookingCurrency,
  type BookingCurrencyCode,
} from './currency';

export {
  ALLOWED_REMINDER_OFFSETS_MINUTES,
  DEFAULT_REMINDER_OFFSETS_MINUTES,
  REMINDER_CRON_WINDOW_MINUTES,
  REMINDER_OFFSET_PRESETS,
  filterReminderOffsetsToAllowed,
  formatReminderOffsetLabel,
  buildReminderScheduleForAppointment,
  getApplicableReminderOffsets,
  pickReminderSelectionForAppointment,
  type ReminderScheduleItem,
  type ReminderScheduleStatus,
  REMINDER_MIN_LEAD_MINUTES,
  normalizeReminderOffsets,
  parseReminderOffsetsJson,
  parseRemindersSentJson,
  reminderEventLabel,
  reminderLogType,
  stringifyReminderOffsets,
  type ReminderOffsetPreset,
} from './reminders';

/** Internal org for platform operators — not used for public booking */
export const PLATFORM_ORG_SLUG = 'slotwise-platform';

export function isPlatformOrgSlug(slug: string | null | undefined): boolean {
  return slug === PLATFORM_ORG_SLUG;
}

export enum UserRole {
  SUPER_ADMIN = 'super_admin',
  ORG_ADMIN = 'org_admin',
  LOCATION_MANAGER = 'location_manager',
  PROVIDER = 'provider',
  CUSTOMER = 'customer',
}

export const STAFF_ROLES: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ORG_ADMIN,
  UserRole.LOCATION_MANAGER,
  UserRole.PROVIDER,
];

export const INVITABLE_STAFF_ROLES: UserRole[] = [
  UserRole.ORG_ADMIN,
  UserRole.LOCATION_MANAGER,
  UserRole.PROVIDER,
];

export enum AppointmentStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  CHECKED_IN = 'checked_in',
  COMPLETED = 'completed',
  NO_SHOW = 'no_show',
  CANCELLED = 'cancelled',
}

export enum AppointmentSource {
  WEB = 'web',
  ADMIN = 'admin',
  API = 'api',
}

/** Payment lifecycle for appointments (including deposits). */
export enum PaymentStatus {
  NOT_REQUIRED = 'not_required',
  PENDING = 'pending',
  DEPOSIT_PAID = 'deposit_paid',
  BALANCE_DUE = 'balance_due',
  PAID = 'paid',
  WAIVED = 'waived',
  FAILED = 'failed',
}

/** How often a booked series repeats. */
export enum RecurrenceFrequency {
  NONE = 'none',
  WEEKLY = 'weekly',
  BIWEEKLY = 'biweekly',
  MONTHLY = 'monthly',
}

export type RecurrenceRule = {
  frequency: RecurrenceFrequency;
  /** Total occurrences including the first (2–52). */
  count: number;
};

export function chargeAmountCents(opts: {
  priceCents: number | null | undefined;
  depositCents: number | null | undefined;
  collectDepositOnly?: boolean;
}): { amountCents: number; paymentStatus: PaymentStatus } {
  const price = Math.max(0, opts.priceCents ?? 0);
  const deposit =
    opts.depositCents != null && opts.depositCents > 0
      ? Math.min(opts.depositCents, price || opts.depositCents)
      : 0;

  if (price <= 0 && deposit <= 0) {
    return { amountCents: 0, paymentStatus: PaymentStatus.NOT_REQUIRED };
  }

  // Deposit is only charged when explicitly enabled (depositRequired).
  if (opts.collectDepositOnly && deposit > 0) {
    const balanceDue = price > deposit;
    return {
      amountCents: deposit,
      paymentStatus: balanceDue ? PaymentStatus.DEPOSIT_PAID : PaymentStatus.PAID,
    };
  }

  // Full price (ignore depositCents unless collectDepositOnly).
  if (price > 0) {
    return { amountCents: price, paymentStatus: PaymentStatus.PAID };
  }

  return { amountCents: deposit, paymentStatus: PaymentStatus.PAID };
}

export function expandRecurrenceStarts(
  firstStartUtc: Date,
  rule: RecurrenceRule,
): Date[] {
  const frequency = rule.frequency;
  const count = Math.max(1, Math.min(52, Math.floor(rule.count || 1)));
  if (frequency === RecurrenceFrequency.NONE || count <= 1) {
    return [new Date(firstStartUtc)];
  }

  const starts: Date[] = [new Date(firstStartUtc)];
  for (let i = 1; i < count; i++) {
    const prev = starts[i - 1]!;
    const next = new Date(prev);
    if (frequency === RecurrenceFrequency.WEEKLY) {
      next.setUTCDate(next.getUTCDate() + 7);
    } else if (frequency === RecurrenceFrequency.BIWEEKLY) {
      next.setUTCDate(next.getUTCDate() + 14);
    } else if (frequency === RecurrenceFrequency.MONTHLY) {
      next.setUTCMonth(next.getUTCMonth() + 1);
    }
    starts.push(next);
  }
  return starts;
}

export enum IntakeFieldType {
  TEXT = 'text',
  TEXTAREA = 'textarea',
  SELECT = 'select',
  CHECKBOX = 'checkbox',
  NUMBER = 'number',
}

export interface IntakeFieldDto {
  id: string;
  label: string;
  helpText?: string | null;
  type: IntakeFieldType | string;
  options?: string[] | null;
  required: boolean;
  order: number;
}

export interface IntakeResponseInput {
  fieldId: string;
  value: string;
}

export interface IntakeResponseDetail {
  fieldLabel: string;
  fieldType: string;
  value: string;
}

export interface AppointmentNoteDto {
  id: string;
  content: string;
  editedAt: string | null;
  createdAt: string;
  author: { id: string; name: string; role: string };
}

export enum AuditAction {
  CREATED = 'created',
  STATUS_CHANGED = 'status_changed',
  RESCHEDULED = 'rescheduled',
  CANCELLED = 'cancelled',
  UPDATED = 'updated',
}

export enum NotificationType {
  BOOKING_CONFIRMATION = 'booking_confirmation',
  /** @deprecated Use REMINDER + reminderMinutesBefore */
  REMINDER_24H = 'reminder_24h',
  /** @deprecated Use REMINDER + reminderMinutesBefore */
  REMINDER_1H = 'reminder_1h',
  REMINDER = 'reminder',
  RESCHEDULED = 'rescheduled',
  CANCELLED = 'cancelled',
  WAITLIST_AVAILABLE = 'waitlist_available',
}

export enum NotificationStatus {
  PENDING = 'pending',
  SENT = 'sent',
  FAILED = 'failed',
}

export interface TimeSlot {
  startUtc: string;
  endUtc: string;
}

export interface SlotQuery {
  providerId: string;
  serviceId: string;
  locationId: string;
  fromDate: string;
  toDate: string;
  timezone: string;
}

export interface BookAppointmentRequest {
  serviceId: string;
  providerId: string;
  locationId: string;
  startUtc: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  idempotencyKey?: string;
  notes?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}
