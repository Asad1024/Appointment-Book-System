import {
  formatAppointmentWhenHtml,
  formatAppointmentWhenPlain,
  guessTimezoneFromPhone,
  resolveCustomerViewerTimezone,
  resolveStaffViewerTimezone,
} from './format-appointment-when';
import type { AppointmentEmailData } from './appointment-emails';

const base: AppointmentEmailData = {
  customerName: 'Test',
  customerPhone: '+923040630451',
  providerPhone: '+923001234567',
  serviceName: 'Discovery Call',
  providerName: 'Ali Chen',
  startUtc: '2026-07-27T05:30:00.000Z', // 9:30 AM Asia/Dubai
  endUtc: '2026-07-27T06:00:00.000Z',
  timezone: 'Asia/Dubai',
  customerTimezone: null,
  manageUrl: 'https://example.com/manage',
  googleCalendarUrl: 'https://example.com/gcal',
  icsDownloadUrl: 'https://example.com/ics',
};

describe('formatAppointmentWhen', () => {
  it('guesses Pakistan timezone from +92 phones', () => {
    expect(guessTimezoneFromPhone('+923040630451')).toBe('Asia/Karachi');
    expect(guessTimezoneFromPhone('+971501234567')).toBe('Asia/Dubai');
  });

  it('shows customer local time from phone when customerTimezone missing', () => {
    const customerTz = resolveCustomerViewerTimezone(base);
    expect(customerTz).toBe('Asia/Karachi');
    const html = formatAppointmentWhenHtml(base, customerTz);
    expect(html).toContain('Your time:');
    expect(html).toContain('10:30 AM');
    expect(html).toContain('Asia/Karachi');
    expect(html).toContain('Office time:');
    expect(html).toContain('9:30 AM');
    expect(html).toContain('Asia/Dubai');
  });

  it('shows staff local time from provider phone', () => {
    const staffTz = resolveStaffViewerTimezone(base);
    expect(staffTz).toBe('Asia/Karachi');
    const text = formatAppointmentWhenPlain(base, staffTz);
    expect(text).toContain('10:30 AM');
    expect(text).toContain('Asia/Karachi');
    expect(text).toContain('Office time:');
    expect(text).toContain('9:30 AM');
  });

  it('keeps explicit customerTimezone over phone guess', () => {
    const data = { ...base, customerTimezone: 'Asia/Dubai' };
    expect(resolveCustomerViewerTimezone(data)).toBe('Asia/Dubai');
    const html = formatAppointmentWhenHtml(data);
    expect(html).toContain('9:30 AM');
    expect(html).not.toContain('Office time:');
  });

  it('uses office timezone for staff without phone', () => {
    const data = { ...base, providerPhone: null };
    expect(resolveStaffViewerTimezone(data)).toBe('Asia/Dubai');
  });
});
