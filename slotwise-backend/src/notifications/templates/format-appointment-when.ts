import { DateTime } from 'luxon';
import type { AppointmentEmailData } from './appointment-emails';

function timezoneLabel(timezone: string): string {
  return timezone.replace(/_/g, ' ');
}

function formatWallClock(iso: string, timezone: string): string {
  const dt = DateTime.fromISO(iso, { zone: 'utc' }).setZone(timezone);
  if (!dt.isValid) return iso;
  return dt.toFormat('cccc, LLL d, yyyy · h:mm a');
}

/** Best-effort IANA zone from E.164 / national phone digits (no extra deps). */
export function guessTimezoneFromPhone(phone?: string | null): string | null {
  const raw = (phone ?? '').trim();
  if (!raw) return null;
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);

  const prefixes: Array<{ prefix: string; tz: string }> = [
    { prefix: '971', tz: 'Asia/Dubai' },
    { prefix: '966', tz: 'Asia/Riyadh' },
    { prefix: '92', tz: 'Asia/Karachi' },
    { prefix: '91', tz: 'Asia/Kolkata' },
    { prefix: '65', tz: 'Asia/Singapore' },
    { prefix: '81', tz: 'Asia/Tokyo' },
    { prefix: '44', tz: 'Europe/London' },
    { prefix: '33', tz: 'Europe/Paris' },
    { prefix: '49', tz: 'Europe/Berlin' },
    { prefix: '61', tz: 'Australia/Sydney' },
    { prefix: '1', tz: 'America/New_York' },
  ];

  for (const { prefix, tz } of prefixes) {
    if (digits.startsWith(prefix)) return tz;
  }

  // Common PK national mobiles (03XXXXXXXXX) when country code was omitted
  if (/^0?3\d{9}$/.test(digits)) return 'Asia/Karachi';
  // Common AE nationals (05XXXXXXX)
  if (/^0?5\d{8}$/.test(digits)) return 'Asia/Dubai';

  return null;
}

export function resolveCustomerViewerTimezone(data: AppointmentEmailData): string {
  const officeTz = data.timezone?.trim() || 'UTC';
  const explicit = data.customerTimezone?.trim();
  if (explicit) return explicit;
  return guessTimezoneFromPhone(data.customerPhone) || officeTz;
}

export function resolveStaffViewerTimezone(data: AppointmentEmailData): string {
  const officeTz = data.timezone?.trim() || 'UTC';
  return guessTimezoneFromPhone(data.providerPhone) || officeTz;
}

export function formatAppointmentWhenHtml(
  data: AppointmentEmailData,
  viewerTimezone?: string | null,
): string {
  const officeTz = data.timezone?.trim() || 'UTC';
  const viewerTz =
    viewerTimezone?.trim() ||
    data.viewerTimezone?.trim() ||
    resolveCustomerViewerTimezone(data);
  const yourWhen = formatWallClock(data.startUtc, viewerTz);
  const sameZone = viewerTz === officeTz;

  const lines = [
    `<strong>Your time:</strong> ${yourWhen} (${timezoneLabel(viewerTz)})`,
  ];

  if (!sameZone) {
    const officeWhen = formatWallClock(data.startUtc, officeTz);
    lines.push(
      `<br /><span style="color:#64748b;font-size:13px;"><strong>Office time:</strong> ${officeWhen} (${timezoneLabel(officeTz)})</span>`,
    );
  }

  return lines.join('');
}

export function formatAppointmentWhenPlain(
  data: AppointmentEmailData,
  viewerTimezone?: string | null,
): string {
  const officeTz = data.timezone?.trim() || 'UTC';
  const viewerTz =
    viewerTimezone?.trim() ||
    data.viewerTimezone?.trim() ||
    resolveCustomerViewerTimezone(data);
  const yourWhen = formatWallClock(data.startUtc, viewerTz);
  const sameZone = viewerTz === officeTz;

  if (sameZone) {
    return `Your time: ${yourWhen} (${timezoneLabel(viewerTz)})`;
  }

  const officeWhen = formatWallClock(data.startUtc, officeTz);
  return `Your time: ${yourWhen} (${timezoneLabel(viewerTz)}). Office time: ${officeWhen} (${timezoneLabel(officeTz)})`;
}
